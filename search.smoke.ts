import { existsSync, readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
const deployed = process.env.CHOLO_PREVIEW_URL;
const server = deployed
  ? undefined
  : await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server?.listen();
const base = deployed ?? server!.resolvedUrls!.local[0];
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(
      engine === chromium ? { channel: "chrome" } : {},
    );
    try {
      const touch = await browser.newPage({
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
      });
      touch.setDefaultTimeout(deployed ? 20000 : 6000);
      await touch.goto(base + "search.html");
      const tabs = touch.getByRole("navigation", { name: "Search mode" });
      const active = tabs.locator('[aria-pressed="true"]');
      await active.waitFor();
      assert.deepEqual(await active.allTextContents(), ["Journey planner"]);
      for (const name of [
        "Bus number",
        "Nearby",
        "Bus number",
        "Journey planner",
      ]) {
        await tabs.getByRole("button", { name, exact: true }).tap();
        assert.deepEqual(await active.allTextContents(), [name]);
      }
      await touch.getByRole("button", { name: /Plan journey/ }).waitFor();
      const fromField = touch.getByLabel("From", { exact: true }),
        toField = touch.getByLabel("To", { exact: true });
      const recent = touch.locator(".recentToggle");
      const catalogue = touch.getByLabel("Catalogue");
      const hasFeed = existsSync("src/search/gtfs.local.json");
      if (hasFeed) {
        await fromField.fill("sealdah stn");
        await touch
          .getByRole("option", { name: /Sealdah Railway Station/ })
          .tap();
        await toField.fill("Lake");
        await touch
          .getByRole("option", { name: /^Lake Town Direct route$/ })
          .tap();
        await touch.locator(".submit").tap();
        await touch.locator(".trip").first().waitFor();
        await catalogue.selectOption("osm");
        assert.equal(await recent.count(), 0);
      }
      await fromField.fill("Dahpa");
      await touch
        .getByRole("option", { name: /Dhapa Similar spelling/ })
        .waitFor();
      await fromField.press("Escape");
      await touch.locator(".submit").tap();
      assert.equal(await recent.count(), 0);
      await fromField.fill("Dhap");
      await fromField.press("ArrowDown");
      await fromField.press("Enter");
      assert.equal(await fromField.inputValue(), "Dhapa");
      await toField.fill("Rub");
      await touch.getByRole("option", { name: /Ruby Direct route/ }).tap();
      await touch.locator(".submit").tap();
      await touch.getByText(/after 6 stops/).waitFor();
      await touch.getByRole("button", { name: "Bus number" }).tap();
      await touch.getByLabel("Bus number", { exact: true }).fill("s9");
      await touch.locator(".submit").tap();
      await touch.reload();
      if (hasFeed) {
        await recent.tap();
        await touch
          .locator(".recentRow")
          .getByText(/Sealdah Railway Station → Lake Town/)
          .waitFor();
        await catalogue.selectOption("osm");
      }
      await recent.tap();
      assert.equal(await touch.locator(".recentRow").count(), 2);
      await touch.getByText("Dhapa → Ruby", { exact: true }).tap();
      await touch.getByText(/after 6 stops/).waitFor();
      assert.equal(await toField.inputValue(), "Ruby");
      await recent.tap();
      assert.equal(await touch.locator(".recentRow").count(), 2);
      await touch.getByRole("button", { name: "Remove Bus s9" }).tap();
      assert.equal(await touch.locator(".recentRow").count(), 1);
      await touch.getByRole("button", { name: "Clear recent searches" }).tap();
      assert.equal(await recent.count(), 0);
      await touch.reload();
      if (hasFeed) await catalogue.selectOption("osm");
      assert.equal(await recent.count(), 0);
      await touch.evaluate(() => {
        let calls = 0;
        Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
          value(success: Function, fail: Function) {
            if (++calls === 1) fail({ code: 1 });
            else
              success({
                coords: {
                  latitude: 22.5859945,
                  longitude: 88.4209109,
                  accuracy: 15,
                },
              });
          },
        });
      });
      const tapButton = (name: string | RegExp) =>
        touch.getByRole("button", { name, exact: true }).tap();
      await tapButton("Nearby");
      await tapButton(/Use my location/);
      await touch.getByText(/Location unavailable/).waitFor();
      const around = touch.getByLabel("Search around a stop", { exact: true });
      await around.fill("Dhapa");
      await around.press("Enter");
      const nearest = touch.locator(".station").first();
      await nearest.getByText("Dhapa", { exact: true }).waitFor();
      await tapButton(/Use my location/);
      await nearest.getByText("Karunamoyee", { exact: true }).waitFor();
      await tapButton("500 m");
      await nearest.getByText("Start here").tap();
      assert.equal(await fromField.inputValue(), "Karunamoyee");
      assert.ok(
        await toField.evaluate((field) => field === document.activeElement),
      );
      if (hasFeed) {
        await catalogue.selectOption("gtfs");
        await fromField.fill("Sealdah Railway Station");
        await toField.fill("Salt Lake Stadium");
        assert.equal(await fromField.inputValue(), "Sealdah Railway Station");
        await touch.locator(".submit").tap();
        const connection = touch.locator(".connection").first();
        await connection.locator(".overview").tap();
        await connection.locator("article").last().waitFor();
        assert.equal(await connection.locator(".trip").count(), 2);
        assert.ok(
          await touch.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await toField.fill("Lake Town");
        await touch.locator(".submit").tap();
        await tapButton(/^1 change/);
        await connection.waitFor();
        const viaNames = await touch
          .locator(".overview span:nth-of-type(2) b")
          .allTextContents();
        assert.equal(viaNames.length, 5);
        assert.equal(new Set(viaNames).size, 5);
        await touch.locator(".alternatives").first().tap();
        assert.ok((await touch.locator(".connection").count()) > 1);
        await tapButton(/^Direct/);
        assert.equal(await connection.count(), 0);
        await touch.route("https://tile.openstreetmap.org/**", (r) =>
          r.abort(),
        );
        const first = touch.locator("article").first();
        await first.getByText("View stop map").tap();
        await first.getByText("↗ Full screen").tap();
        await first.getByText("Preview from Sealdah Railway Station").tap();
        await first
          .getByText("Waiting at Sealdah Railway Station", { exact: true })
          .waitFor();
        await first
          .getByText("Get off at Lake Town", { exact: true })
          .waitFor();
        await touch.goBack();
        await first.getByText("End preview").waitFor({ state: "detached" });
        await first.getByText("Preview ride").tap();
        await touch.setViewportSize({ width: 740, height: 360 });
        await touch.locator(".waitingPicker").waitFor();
        assert.ok(
          (await touch.locator(".stopMap").boundingBox())!.height >= 150,
        );
        await touch.goBack();
        await touch.locator(".waitingPicker").waitFor({ state: "detached" });
        await touch.goBack();
        await touch.locator(".expandedMap").waitFor({ state: "detached" });
        await touch.goBack();
        await touch.locator(".mapPanel").waitFor({ state: "detached" });
        await first.getByText("View stop map").waitFor();
        assert.equal(await toField.inputValue(), "Lake Town");
        assert.equal(new URL(touch.url()).search, "");
      }
      await touch.close();

      const context = await browser.newContext({
        viewport: { width: 360, height: 740 },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(deployed ? 20000 : 5000);
      const gpsRequests: string[] = [];
      context.on("console", (message) => {
        if (message.text().startsWith("GPS requested"))
          gpsRequests.push(message.text());
      });
      function monitorLocation() {
        for (const method of ["getCurrentPosition", "watchPosition"]) {
          Object.defineProperty(navigator.geolocation, method, {
            value: console.error.bind(console, "GPS requested", method),
          });
        }
      }
      await page.goto(base + "search.html");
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
        await page.locator(".pilots button").getByText("46B").click();
        const direction = await cards
          .last()
          .locator(".route strong")
          .innerText();
        await cards.last().locator(".saveRoute").click();
        assert.equal(
          await cards
            .first()
            .locator(".saveRoute")
            .getAttribute("aria-pressed"),
          "false",
        );
        await page.reload();
        await click("Saved routes (1)");
        assert.equal(await cards.count(), 1);
        assert.equal(
          await cards.locator(".route strong").innerText(),
          direction,
        );
        await page.getByLabel("Catalogue").selectOption("osm");
        await click("Saved routes (0)");
        await page.getByText(/No saved routes/).waitFor();
        await page.getByLabel("Catalogue").selectOption("gtfs");
        await click("Saved routes (1)");
        await cards.locator(".saveRoute").click();
        await page.getByText(/No saved routes/).waitFor();
        await click("Back to search results");
        await page.reload();
        await page.getByText(/Saved routes .0./).waitFor();
        const requests: string[] = [];
        page.on("request", (req) => {
          if (!req.url().startsWith(base)) requests.push(req.url());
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
            await panel.getByText("Simulation only · No shared bus").waitFor();
            assert.ok(
              (await panel.innerText()).includes("Awaiting verification"),
            );
            assert.equal(
              await panel
                .locator(".stopDot")
                .evaluateAll((dots) =>
                  dots.reduce(
                    (sum, dot) => sum + Number(dot.getAttribute("data-count")),
                    0,
                  ),
                ),
              pattern.ids.length,
            );
            assert.ok(
              (await panel.locator(".leaflet-overlay-pane path").count()) > 0,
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
        await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
        await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
        await page.reload();
        await page.locator(".board").first().waitFor();
        const viewer = await page.context().newPage();
        viewer.setDefaultTimeout(deployed ? 20000 : 5000);
        viewer.on("request", (req) => {
          if (!req.url().startsWith(base)) requests.push(req.url());
        });
        await viewer.goto(page.url());
        await page.evaluate(monitorLocation);
        await viewer.evaluate(monitorLocation);
        const empty = "Simulation only · No shared bus";
        for (const bus of ["S-9", "46B"]) {
          for (const p of [viewer, page])
            await p
              .locator(".pilots button")
              .getByText(bus, { exact: true })
              .click();
          for (const i of [0, 1]) {
            const card = cards.nth(i);
            const waiting = viewer.locator("article").nth(i);
            await waiting.getByText("View stop map").click();
            await waiting.getByText(empty).waitFor();
            const lakeTown = bus === "46B" && i === 0;
            if (lakeTown)
              await waiting
                .locator(".mapPanel select")
                .selectOption({ label: "35 · Lake Town" });
            await waiting.getByText("Wait at selected stop").click();
            if (!lakeTown) await waiting.getByText("Fit route").click();
            const confirm = async () => {
              await card.getByText("I'm on this bus").click();
              assert.ok(
                (await card.locator(".consent").innerText()).includes(
                  await card.locator(".route strong").innerText(),
                ),
              );
              await card.getByText("Confirm bus and direction").click();
            };
            await confirm();
            await card.getByText("Don't allow").click();
            await card.getByText(/Permission declined/).waitFor();
            assert.equal(await page.locator(".sharing").count(), 0);
            await confirm();
            await card.getByText("Allow simulation and start sharing").click();
            await waiting.locator(".busPin").waitFor();
            await waiting.locator(".waitDot").waitFor();
            await waiting.getByText("↗ Full screen").click();
            if (!lakeTown) await waiting.getByText("Resume auto-zoom").click();
            await waiting.getByText("Pause auto-zoom").waitFor();
            await waiting.locator(".waitingLabel").waitFor();
            assert.ok(
              (await waiting.locator(".stopMap").boundingBox())!.height >
                740 * 0.78,
            );
            assert.equal(await waiting.locator(".expandedMap").count(), 1);
            if (lakeTown) {
              await waiting
                .locator(".reportArrival .arrival")
                .getByText(/away · ETA/)
                .waitFor();
              const scale = waiting.locator(".leaflet-control-scale-line");
              const meters = async () => {
                const label = await scale.innerText();
                return parseFloat(label) * (label.includes("km") ? 1000 : 1);
              };
              const initial = await meters();
              const firstReport = await waiting
                .locator(".report p")
                .textContent();
              await card.getByText("Replay at 10×").click();
              for (let step = 1; step <= 18; step++) {
                const ids = expected[0].ids;
                const name = feed.names[ids[Math.floor(ids.length / 3) + step]];
                await page.clock.fastForward(step === 1 ? 2000 : 300);
                await waiting
                  .getByText("Approx. location near " + name, { exact: true })
                  .waitFor({ state: "attached" });
                const samples = [];
                const camera = [];
                for (const elapsed of [0, 425, 850, 1275, 1700]) {
                  if (elapsed) await page.clock.fastForward(425);
                  const frame = (await waiting
                    .locator(".stopMap")
                    .boundingBox())!;
                  for (const marker of [
                    ".busPin",
                    ".waitDot",
                    ".waitingLabel",
                  ]) {
                    const box = (await waiting.locator(marker).boundingBox())!;
                    if (marker === ".waitDot")
                      camera.push([box.x, box.y].join(","));
                    if (marker === ".busPin")
                      samples.push([box.x, box.y].join(","));
                    assert.ok(
                      box.x >= frame.x &&
                        box.y >= frame.y &&
                        box.x + box.width <= frame.x + frame.width &&
                        box.y + box.height <= frame.y + frame.height,
                      marker +
                        " outside map on step " +
                        step +
                        " at " +
                        elapsed +
                        "ms " +
                        JSON.stringify({ box, frame }),
                    );
                  }
                }
                if (step === 16) {
                  assert.ok(
                    new Set(camera).size >= 4,
                    "Expected intermediate map positions: " + camera,
                  );
                  assert.ok(
                    new Set(samples).size >= 4,
                    "Expected intermediate bus positions: " + samples,
                  );
                }
                if (step === 17) {
                  assert.match(
                    await waiting.locator(".report p").innerText(),
                    /near Lake Town$/,
                  );
                  assert.ok((await meters()) < initial);
                }
              }
              await card.getByText("Replay at 10×").click();
              await waiting
                .getByText(firstReport!, { exact: true })
                .waitFor({ state: "attached" });
              await card.getByText("Normal speed").click();
              await page.clock.fastForward(19000);
              assert.equal(
                await waiting.locator(".report p").textContent(),
                firstReport,
              );
              await page.clock.fastForward(1000);
              await waiting
                .locator(".report p")
                .filter({ hasNotText: firstReport! })
                .waitFor({ state: "attached" });
              await waiting.getByText("Pause auto-zoom").click();
              await waiting.getByText("Resume auto-zoom").click();
              await waiting.locator(".leaflet-control-zoom-out").click();
              // Leaflet starts manual zoom on the next animation frame.
              await page.clock.runFor(400);
              await waiting.getByText("Resume auto-zoom").waitFor();
            }
            await viewer.keyboard.press("Escape");
            await waiting.getByText("↗ Full screen").waitFor();
            await waiting.getByText("Fit route").click();
            await waiting
              .getByText("Simulated · " + bus, { exact: false })
              .waitFor();
            await viewer
              .locator("article")
              .nth(1 - i)
              .getByText("View stop map")
              .click();
            await viewer
              .locator("article")
              .nth(1 - i)
              .getByText(empty)
              .waitFor();
            await viewer
              .locator("article")
              .nth(1 - i)
              .getByText("Close map")
              .click();
            if (bus === "S-9" && i === 0) {
              const before = await waiting.locator(".report p").innerText();
              await page.clock.fastForward(20000);
              await waiting
                .locator(".report p")
                .filter({ hasNotText: before })
                .waitFor();
              await click("Pause updates");
              await page.clock.fastForward(40000);
              await waiting.getByText("Fresh · Updated 40s ago").waitFor();
              await page.clock.fastForward(1000);
              await waiting.locator(".busPin.stale").waitFor();
              await page.clock.fastForward(49000);
              await waiting.getByText(empty).waitFor();
              assert.equal(await waiting.locator(".busPin").count(), 0);
              await click("Resume updates");
              await waiting.locator(".busPin").waitFor();
              await page.clock.fastForward(1390000);
              await page.getByText("Are you still on the bus?").waitFor();
              await click("Extend 30 min");
              await page.clock.fastForward(300000);
              await page.getByText(/Sharing active/).waitFor();
              await page.clock.fastForward(1500000);
              await page.getByText(/sharing expired/).waitFor();
            } else {
              if (bus === "46B" && i === 1) {
                await page.evaluate(() => {
                  Object.defineProperty(document, "hidden", {
                    configurable: true,
                    value: true,
                  });
                  document.dispatchEvent(new Event("visibilitychange"));
                });
                await page.clock.fastForward(91000);
                await waiting.getByText(empty).waitFor();
                await page.evaluate(() => {
                  Reflect.deleteProperty(document, "hidden");
                  document.dispatchEvent(new Event("visibilitychange"));
                });
                await waiting.locator(".busPin").waitFor();
              }
              await card.getByText("Close map").click();
              await click("Stop sharing");
            }
            await waiting.getByText(empty).waitFor();
            await waiting.getByText("Close map").click();
            if (await card.getByText("Close map").count())
              await card.getByText("Close map").click();
            await click("Dismiss");
          }
        }
        await viewer.close();
        assert.deepEqual(requests, []);
        await page.clock.resume();
        await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
        await cards.first().getByText("View stop map").click();
        await click("↗ Full screen");
        await click("Options");
        await click("Load streets");
        const mapFrame = page.locator(".expandedMap .stopMap");
        assert.ok((await mapFrame.boundingBox())!.height >= 300);
        await page.getByText(/Some street tiles/).waitFor();
        await page.getByText("OpenStreetMap contributors").first().waitFor();
        // A street outage must bring the stop markers back automatically.
        assert.ok((await page.locator(".stopDot:visible").count()) > 0);
        await page.locator(".stopDot").first().waitFor();
        await click("Options");
        await click("Zoom to streets near");
        await click("Options");
        await click("Hide streets");
        await click("Preview ride");
        const picker = page.locator(".waitingPicker");
        const startButton = picker.getByText("Start preview");
        assert.equal(await startButton.count(), 0);
        assert.equal(await mapFrame.locator(".busPin").count(), 0);
        await picker.getByText("Select on map").click();
        assert.ok(await startButton.isDisabled());
        await mapFrame.click({ position: { x: 80, y: 120 } });
        await picker.getByText(/Nearest listed stop/).waitFor();
        await mapFrame.locator(".waitDot").waitFor();
        await picker.getByText("Back").click();
        await picker.getByText("Cancel").click();
        assert.equal(await mapFrame.locator(".waitDot").count(), 0);
        await click("Preview ride");
        await picker.locator("input").fill("xyzabc");
        await picker.getByText(/No matching stop/).waitFor();
        await picker.locator("input").fill("laketow");
        await picker.getByText("35 · Lake Town").click();
        await startButton.click();
        await page.getByText("Waiting at Lake Town").waitFor();
        const estimate = page.locator(".ridePreview .arrival");
        const initialTime = await estimate.innerText();
        assert.match(initialTime, /away · ETA/);
        await page.waitForTimeout(1200);
        assert.notEqual(
          (await estimate.innerText()).split("ETA")[1],
          initialTime.split("ETA")[1],
        );
        await mapFrame.locator(".waitingLabel").waitFor();
        const vehicle = mapFrame.locator(".busPin");
        await vehicle.waitFor();
        const before = await vehicle.getAttribute("style");
        await page.waitForTimeout(650);
        assert.notEqual(await vehicle.getAttribute("style"), before);
        assert.match(
          (await vehicle.locator("svg").getAttribute("style")) ?? "",
          /rotate/,
        );
        assert.ok(
          (await mapFrame.locator(".leaflet-overlay-pane path").count()) > 0,
        );
        await mapFrame.locator(".leaflet-control-zoom-out").click();
        await click("Follow bus");
        await click("End preview");
        await vehicle.waitFor({ state: "detached" });
        await click("Preview ride");
        await picker.getByText("Just track the bus").click();
        await vehicle.waitFor();
        assert.equal(await mapFrame.locator(".waitDot").count(), 0);
        assert.equal(await estimate.count(), 0);
        assert.equal(
          await page
            .locator(".ridePreview")
            .getByText(/Waiting at/)
            .count(),
          0,
        );
        await click("End preview");
        assert.ok((await mapFrame.boundingBox())!.height >= 300);
        await page.keyboard.press("Escape");
        await click("Close map");
        await click("Bus number");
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
        for (const [bus, hasRoad] of [
          ["46", true],
          ["AC-12", !!feed.estimates],
        ] as const) {
          await number.fill(bus);
          await click("Search buses");
          const result = cards.first();
          await result.getByText("View stop map").click();
          await result.getByText("Preview ride", { exact: false }).click();
          await result.getByText("Select on map").click();
          await result
            .locator(".stopMap")
            .click({ position: { x: 72, y: 110 } });
          await result
            .locator(".waitingPicker")
            .getByText(/Nearest listed stop/)
            .waitFor();
          await result.getByText("Start preview").click();
          await result.locator(".busPin").waitFor();
          await result
            .locator(".ridePreview")
            .getByText(/Nearest stop ·/)
            .waitFor();
          await result.locator(".ridePreview .arrival").waitFor();
          assert.equal(
            (await result.locator(".leaflet-overlay-pane path").count()) > 0,
            hasRoad,
          );
          if (bus === "AC-12" && hasRoad) {
            await result
              .getByText(/Simulated ride · Estimated roads/)
              .waitFor();
            const pin = result.locator(".busPin");
            const position = await pin.getAttribute("style");
            await page.waitForTimeout(500);
            assert.notEqual(await pin.getAttribute("style"), position);
          }
          if (!hasRoad)
            await result.getByText(/Simulated ride · Stops only/).waitFor();
          await result.getByText("End preview").click();
          await result.getByText("Close map").click();
        }
        await number.fill("4");
        await click("Search buses");
        await click("Show more results");
        assert.equal(await cards.count(), 20);
        await click("Journey planner");
        await page
          .getByLabel("From", { exact: true })
          .fill("Sealdah Railway Station");
        await click("Search buses");
        await page.locator("article .trip").first().waitFor();
        await page.getByLabel("To", { exact: true }).fill("Lake Town");
        for (let i = 0; i < 2; i++) {
          await click("Plan journey");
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
      await click("Plan journey");
      await page.getByText(/after 6 stops/).waitFor();
      assert.equal(await page.locator("li").count(), 33);
      await click("View stop map");
      await page.getByText(/Preview ride/).waitFor();
      assert.equal(
        await page
          .locator(".stopDot")
          .evaluateAll((dots) =>
            dots.reduce(
              (sum, dot) => sum + Number(dot.getAttribute("data-count")),
              0,
            ),
          ),
        33,
      );
      await click("Close map");
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await click("Swap stops");
      await click("Plan journey");
      await page.getByText(/No direct/).waitFor();
      await click("Bus number");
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
      await page.locator(".saveRoute").click();
      await click("Saved routes (1)");
      await click("Back to search results");
      assert.equal(await page.locator("input").inputValue(), "s9");
      await page.locator(".saveRoute").click();
      await page.addInitScript(() =>
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new Error("Storage blocked");
          },
        }),
      );
      await page.reload();
      await page.getByText(/Changes last only in this tab/).waitFor();
      await page.locator(".saveRoute").first().click();
      await click("Saved routes (1)");
      assert.equal(await page.locator("article").count(), 1);
      await page.getByLabel("From", { exact: true }).fill("Ruby");
      await click("Search buses");
      await page.locator(".recentToggle").click();
      await page.getByText("This tab only", { exact: true }).waitFor();
      assert.deepEqual(gpsRequests, []);
      console.log(engine.name(), "passed");
    } finally {
      await browser.close();
    }
  }
} finally {
  await server?.close();
}
