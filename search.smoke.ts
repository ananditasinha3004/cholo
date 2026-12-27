import { existsSync, readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server.listen();
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(
      engine === chromium ? { channel: "chrome" } : {},
    );
    try {
      const page = await browser.newPage({
        viewport: { width: 360, height: 740 },
      });
      page.setDefaultTimeout(5000);
      await page.goto(server.resolvedUrls!.local[0] + "search.html");
      const click = (name: string) =>
        page.getByRole("button", { name }).click();
      await page
        .locator(".heading small")
        .getByText("Awaiting verification")
        .waitFor();
      const path = "src/search/gtfs.local.json";
      assert.equal(
        await page.locator("select").count(),
        existsSync(path) ? 1 : 0,
      );
      if (existsSync(path)) {
        const feed = JSON.parse(readFileSync(path, "utf8"));
        const expected = feed.patterns.filter(
          (r: { number: string }) => r.number === "46B",
        );
        assert.ok(expected.length >= 2);
        const cards = page.locator("article");
        assert.equal(await cards.count(), 2);
        assert.equal(
          await page
            .locator("article small")
            .getByText("Awaiting verification")
            .count(),
          2,
        );
        const requests: string[] = [];
        page.on("request", (req) => {
          if (!req.url().startsWith(server.resolvedUrls!.local[0]))
            requests.push(req.url());
        });
        for (const bus of ["S-9", "46B"]) {
          await page
            .locator(".pilots button")
            .getByText(bus, { exact: true })
            .click();
          const patterns = feed.patterns.filter(
            (r: { number: string }) => r.number === bus,
          );
          assert.equal(patterns.length, 2);
          for (const [i, pattern] of patterns.entries()) {
            const card = cards.nth(i);
            await card.getByText("View stop map").click();
            const panel = card.locator(".mapPanel");
            await panel.getByText("No live buses currently shared").waitFor();
            assert.ok(
              (await panel.innerText()).includes("Awaiting verification"),
            );
            assert.equal(
              await panel.locator(".stopDot").count(),
              pattern.ids.length,
            );
            assert.equal(
              await panel.locator(".leaflet-overlay-pane path").count(),
              0,
            );
            await panel.locator("select").selectOption("3");
            await click("Wait at selected stop");
            const coords = feed.coordinates[pattern.ids[3]]
              .map((n: number) => n.toFixed(5))
              .join(", ");
            assert.ok(
              (await panel.locator(".waiting").innerText()).includes(coords),
            );
            await click("Clear point");
            await panel
              .locator(".stopMap")
              .click({ position: { x: 70, y: 130 } });
            await panel.locator(".waiting").waitFor();
            await click("Fit route");
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
            await click("Close map");
            await card.getByText("View stop map").click();
            assert.equal(await panel.locator(".waiting").count(), 0);
            await click("Close map");
          }
        }
        assert.deepEqual(requests, []);
        await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
        await cards.first().getByText("View stop map").click();
        await click("Load streets");
        await page.getByText(/Some street tiles/).waitFor();
        await page.getByText("OpenStreetMap contributors").first().waitFor();
        await click("Hide streets");
        await click("Close map");
        await click("By bus number");
        const number = page.locator("input");
        await number.fill("46B");
        await click("Search buses");
        for (const [i, pattern] of expected.slice(0, 2).entries()) {
          const card = cards.nth(i);
          assert.equal(await card.locator("b").innerText(), "46B");
          assert.equal(await card.locator("li").count(), pattern.ids.length);
          assert.equal(
            await card.locator("small").innerText(),
            "Awaiting verification",
          );
        }
        await number.fill("4");
        await click("Search buses");
        await click("Show more results");
        assert.equal(await cards.count(), 20);
        await click("By stops");
        await page
          .getByLabel("From", { exact: true })
          .fill("Sealdah Railway Station");
        await click("Search buses");
        await page.locator("article .trip").first().waitFor();
        await page.getByLabel("To", { exact: true }).fill("Lake Town");
        for (let i = 0; i < 2; i++) {
          await click("Search buses");
          await page
            .locator("article b")
            .getByText("46B", { exact: true })
            .first()
            .waitFor();
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          await click("Swap stops");
        }
        await page.locator("select").selectOption("osm");
      }
      await page.getByLabel("From", { exact: true }).fill("Dhapa");
      await page.getByLabel("To", { exact: true }).fill("Ruby");
      await click("Search buses");
      await page.getByText(/after 6 stops/).waitFor();
      assert.equal(await page.locator("li").count(), 33);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await click("Swap stops");
      await click("Search buses");
      await page.getByText(/No direct/).waitFor();
      await click("By bus number");
      await page.locator("input").fill("99");
      await click("Search buses");
      await page.getByText(/No matching/).waitFor();
      await page.locator("input").fill("s9");
      await click("Search buses");
      await page.getByText("S-9", { exact: true }).waitFor();
      await page
        .locator(".heading small")
        .getByText("Awaiting verification")
        .waitFor();
      assert.equal(
        await page.locator("article small").innerText(),
        "Awaiting verification",
      );
      console.log(engine.name(), "passed");
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
