import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "vite";
import { chromium, webkit } from "playwright";
import { inbox, validate, catalogue } from "./inbox.ts";
import { routeReports } from "./plugin.ts";

const base = {
  source: "osm",
  routeId: "osm-15351819",
  issue: "name",
  stop: 10,
  note: "Check this sign",
  id: randomUUID(),
};
const lookup = catalogue(process.cwd());
function disposable(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "cholo-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "reports");
}
test("only catalogue facts and report fields enter the queue", () => {
  for (const invalid of [
    { issue: "bad" },
    { stop: -1 },
    { stop: 33 },
    { stop: null },
    { stop: 2.2 },
    { note: "A".repeat(401) },
    { issue: "missing", note: "  " },
    { source: "other" },
    { routeId: "invalid" },
    { id: "bad" },
  ]) {
    assert.equal(validate({ ...base, ...invalid }, lookup), undefined);
  }
  const report = validate({ ...base, number: "fake", gps: 123 }, lookup)!;
  assert.equal(report.number, "S-9");
  assert.deepEqual(report.stop, { sequence: 11, name: "Dhapa" });
  assert.equal("gps" in report, false);
  assert.ok(
    validate({ ...base, stop: null, issue: "direction", note: "" }, lookup),
  );
});
test("retries, review, rate limit and automatic expiry", (t) => {
  const dir = disposable(t);
  let now = Date.now();
  const queue = inbox(dir, () => now);
  const report = validate(base, lookup)!;
  assert.equal(queue.submit(report), 201);
  assert.equal(statSync(dir).mode & 0o077, 0);
  assert.equal(queue.submit(report), 200);
  assert.equal(queue.submit({ ...report, note: "changed" }), 409);
  queue.manage("review", report.id.slice(0, 8));
  assert.equal(queue.list()[0].reviewed, true);
  assert.equal(queue.submit(report), 200);
  for (let i = 0; i < 9; i++)
    assert.equal(queue.submit({ ...report, id: randomUUID() }), 201);
  assert.equal(queue.submit({ ...report, id: randomUUID() }), 429);
  queue.manage("delete", report.id);
  assert.equal(queue.list().length, 9);
  now += 30 * 86400000;
  assert.equal(queue.list().length, 0);
});
for (const engine of [chromium, webkit])
  test(engine.name() + " local inbox on mobile", async (t) => {
    const dir = disposable(t);
    const server = await createServer({
      configFile: false,
      plugins: [routeReports(dir)],
      server: { host: "127.0.0.1", port: 0 },
    });
    try {
      await server.listen();
      const url = server.resolvedUrls!.local[0];
      const endpoint = url + "api/route-reports";
      assert.equal((await fetch(endpoint)).status, 405);
      assert.equal(
        (
          await fetch(endpoint, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: "https://example.org",
            },
            body: JSON.stringify(base),
          })
        ).status,
        403,
      );
      const browser = await engine.launch(
        engine === chromium ? { channel: "chrome" } : {},
      );
      try {
        const page = await browser.newPage({
          viewport: { width: 340, height: 680 },
          hasTouch: true,
          isMobile: true,
        });
        page.setDefaultTimeout(6000);
        await page.goto(url + "search.html");
        const hasFeed = existsSync("src/search/gtfs.local.json");
        if (hasFeed)
          await page.locator(".pilots button").getByText("46B").tap();
        const card = page.locator("article").last();
        const direction = await card.locator(".route strong").innerText();
        const trigger = card.locator(".reportRouteButton");
        const dialog = page.getByRole("dialog");
        const send = dialog.getByRole("button", { name: "Submit report" });
        await trigger.tap();
        await dialog.getByText(direction, { exact: true }).waitFor();
        await dialog.getByText("Cancel").tap();
        await dialog.waitFor({ state: "hidden" });
        assert.equal(inbox(dir).list().length, 0);
        await trigger.tap();
        await dialog.locator("select").first().selectOption("skipped");
        await send.tap();
        assert.equal(inbox(dir).list().length, 0);
        await dialog.locator("select").last().selectOption("2");
        await dialog.locator("textarea").fill("Please check the stop.");
        assert.ok(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
        if (process.env.REPORT_SCREENSHOT && engine === chromium)
          await page.screenshot({ path: process.env.REPORT_SCREENSHOT });
        // The rider can leave a slow request, keep the draft, and retry with
        // the same ID, even if the first request may have reached the server.
        let firstId = "";
        await page.route(
          endpoint,
          async (r) => {
            firstId = r.request().postDataJSON().id;
            await new Promise((resolve) => setTimeout(resolve, 1600));
            await r.abort().catch(() => {});
          },
          { times: 1 },
        );
        await send.tap();
        await dialog.getByRole("button", { name: "Close", exact: true }).tap();
        await dialog.waitFor({ state: "hidden" });
        await trigger.tap();
        assert.equal(
          await dialog.locator("textarea").inputValue(),
          "Please check the stop.",
        );
        assert.ok(firstId);
        const retry = dialog.getByRole("button", { name: "Try again" });
        // Drop the first response after the server has written it. Retrying should produce just one report.
        await page.route(
          endpoint,
          async (route) => {
            assert.equal(route.request().postDataJSON().id, firstId);
            await route.fetch();
            await route.abort();
          },
          { times: 1 },
        );
        await retry.tap();
        await dialog.getByText(/Couldn’t confirm delivery/).waitFor();
        assert.equal(
          await dialog.locator("textarea").inputValue(),
          "Please check the stop.",
        );
        await dialog.getByRole("button", { name: "Try again" }).tap();
        const rows = inbox(dir).list();
        assert.equal(rows.length, 1);
        const r = rows[0].report;
        await dialog
          .getByText(new RegExp("Reference " + r.id.slice(0, 8)))
          .waitFor();
        assert.equal(r.from + " → " + r.to, direction);
        assert.equal(r.stop?.sequence, 3);
        assert.equal(r.source, hasFeed ? "gtfs" : "osm");
        await dialog.getByText("Done").tap();
        await dialog.waitFor({ state: "hidden" });
        if (hasFeed) await page.getByLabel("Catalogue").selectOption("osm");
        await trigger.tap();
        await dialog.locator("select").first().selectOption("missing");
        await dialog.locator("textarea").fill("  ");
        await send.tap();
        await dialog.getByRole("alert").waitFor();
        await dialog.locator("textarea").fill("Test missing stop");
        await send.tap();
        await dialog.getByText("Report saved").waitFor();
        assert.equal(inbox(dir).list()[0].report.routeId, "osm-15351819");
        assert.equal(inbox(dir).list().length, 2);
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      } finally {
        await browser.close();
      }
    } finally {
      await server.close();
    }
  });
