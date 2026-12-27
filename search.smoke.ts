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
      await page.getByText("Awaiting verification").waitFor();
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
      await page.getByText("Awaiting verification").waitFor();
      console.log(engine.name(), "passed");
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
