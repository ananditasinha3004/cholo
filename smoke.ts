import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.VITE_TRACKER_URL = "/fake-tracker";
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
      const calls: string[] = [];
      const events: any[] = [];
      let started = Date.now();
      await page.route("**/fake-tracker", (route) => {
        const raw = route.request().postData()!;
        assert.doesNotMatch(raw, /latitude|longitude|FAKE_COORDINATE/);
        const request = JSON.parse(raw);
        calls.push(request.action);
        const now = Date.now();
        if (request.action === "start") started = now;
        if (request.action === "fix")
          events.push({ ...request, received: now });
        return route.fulfill({
          json: {
            now,
            started,
            state: request.action === "stop" ? "stopped" : "active",
            until: now + 90000,
            accepted: true,
            id: "fake",
            events,
          },
        });
      });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "geolocation", {
          value: {
            getCurrentPosition(ok, fail) {
              if (window.allowed) ok();
              else fail({ code: 1 });
            },
            watchPosition(ok) {
              ok({
                timestamp: Date.now(),
                coords: {
                  accuracy: 15,
                  latitude: "FAKE_COORDINATE",
                  longitude: "FAKE_COORDINATE",
                },
              });
              return 0;
            },
            clearWatch() {
              window.cleared = true;
            },
          },
        });
      });
      await page.goto(server.resolvedUrls!.local[0]);
      await page.locator("input").fill("fake");
      const click = (name: string) =>
        page.getByRole("button", { name }).click();
      await click("Continue");
      await click("Start sharing");
      await page.getByText(/Location denied/).waitFor();
      assert.deepEqual(calls, ["check"]);
      await page.evaluate(() => (window.allowed = true));
      await click("Start sharing");
      await page.getByText(/receipt confirmed/).waitFor();
      assert.equal(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        true,
      );
      await click("Stop sharing");
      await page.getByText(/Server session · stopped/).waitFor();
      assert.equal(await page.evaluate(() => window.cleared), true);
      assert.deepEqual(calls, ["check", "start", "fix", "stop"]);
      await click("Back to setup");
      await click("Start sharing");
      await page.getByText(/receipt confirmed/).waitFor();
      await page.route("**/fake-tracker", (route) => route.abort());
      await click("Stop sharing");
      await page.getByText(/Stopped on this phone/).waitFor();
      console.log(engine.name(), "passed with fake location and API");
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
