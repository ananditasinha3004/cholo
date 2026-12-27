# Cholo

Cholo is a Kolkata bus prototype. Search by bus number or stop, check the direction, and watch a simulated bus approach your waiting point.

**Phase 5 · Local preview.** Bus positions and arrival times are simulated. All route data is awaiting independent verification. A fresh clone includes the 33-stop S-9 draft from Karunamoyee to Jadavpur 8B. The larger Kolkata catalogue stays private.

## Try the map

Use Node.js 22.12 or later and npm. Keep the development server on localhost.

```sh
git clone https://github.com/ananditasinha3004/cholo.git
cd cholo
npm ci
npm run search
```

The browser opens `/search.html`. Search for **S9** by bus number or try **Dhapa** to **Ruby** under **By stops**. Enter one stop to see all routes serving it. With two stops, Cholo checks the order. Swapping Dhapa and Ruby shows the missing return direction in the included draft.

Choose **View stop map** and then **Preview ride**.

| Option | What happens |
| --- | --- |
| **Search for a stop** | Type a name or alias, choose a stop on this route and select **Start preview**. |
| **Select on map** | Zoom in and tap the street where you're waiting. Tap again to move the pin. Check the nearest listed stop and select **Start preview**. |
| **Just track the bus** | Follow the simulated bus from the origin without setting a waiting point. |

With a waiting point, the bus starts up to three stops earlier. The map keeps both markers in view as the bus approaches. Drag or zoom to explore, then choose **Follow bus** to recenter. **End preview** returns to the route overview. Canceling preserves the previous selection. Closing the map clears it.

### Distance and arrival time

- **Distance** is the straight-line gap between the bus and your selected stop or pin.
- **ETA** counts down to your stop. For a street pin, the destination is the nearest listed stop on this route. The countdown includes simulated travel and intermediate pauses.
- **At estimated point** appears when the simulated road position is more than 30 m from the listed stop. Cholo shows the gap so you can see why the markers differ.

The teal line follows draft roads or estimated connections. Without a usable path the bus advances by stop. Reduced motion skips movement between stops. Road estimates can differ from the actual itinerary.

### Map controls and privacy

Use **Full screen** and **Options** for **Fit route**, street tiles and stop selection. **Show stop markers** restores numbered stops in street mode. Use the nearby street zoom to inspect a waiting point. Escape closes the picker or options before leaving full screen.

The map preview never requests GPS. Stop search and waiting points stay in the browser. Streets are off initially. **Load streets**, **Select on map** and starting a preview request tiles for the visible area from OpenStreetMap. The draft stops remain available if tiles fail. Review the [tile policy](https://operations.osmfoundation.org/policies/tiles/) before wider use.

## Simulate two riders

Open the same local search URL in two visible windows of the same browser profile. Use the same bus and direction in both.

1. In the passenger window, open the map and optionally set a waiting point.
2. In the contributor window, choose **I'm on this bus**, confirm the trip and allow the simulation. Declining leaves sharing off. A shared report takes precedence over a ride preview.
3. Watch the yellow bus advance one stop every 20 seconds. **Use 10× speed** changes the interval to two seconds. **Replay at 10×** restarts the sample. **Normal speed** restores the original interval. In full screen, look under **Options**.
4. Try **Pause updates** or hide the contributor tab. ETA becomes unavailable when the next report is overdue. Reports turn grey after 40 seconds and disappear at 90 seconds. **Stop sharing** removes the report immediately.
5. A reminder appears after 25 minutes. Extending resets the 30-minute session timer. Replay speed leaves expiry and reminders unchanged.

Distance uses the most recent reported stop. ETA uses the reporting interval. With a waiting point, auto-zoom frames the bus and pin together. Manual navigation pauses following. Choose **Resume auto-zoom** to restore it.

The windows exchange temporary session and trip IDs, simulated stop indices, speed and timing through BroadcastChannel. Sharing stays in memory on the same origin and browser profile. Closing or reloading the contributor page ends the session. An abrupt disconnect leaves the last report to expire.

## Development and tests

Run these commands from the repository root. Automated tests use simulated data and disposable databases. Browser checks require Google Chrome and Playwright WebKit.

| Command | Coverage |
| --- | --- |
| `npm test` | Tracker access, expiry, retention and freshness |
| `npm run test:catalogue` | Route evidence, order, corrections and access controls |
| `npm run test:search` | S-9 fixture, search, road geometry, distance and ETA |
| `npm run phone` | Simulated phone location and tracker API in Chrome and WebKit |
| `npm run smoke:search` | Mobile search and maps, with additional sharing and ride checks when the local feed is available |
| `npm run build` | Type checking and the phone tracker production build |

Install the WebKit browser with `npx playwright install webkit` if needed. The default production build excludes the local search page. Use `npm run search` for the map.

The optional development file `src/search/gtfs.local.json` is ignored by Git. When present, its catalogue opens by default and the selector lets you return to the S-9 draft. The full local continuity check covers 2,442 trip patterns and 69,918 sections. That check skips automatically without the file. Keep source downloads, private feeds, completed forms and credentials out of the repository.

## Phone testing

The separate invitation-only tracker measures update reliability. Run `npm run dev` to preview its interface. Physical testing requires HTTPS, a configured `VITE_TRACKER_URL` and an invitation. Coordinates stay on the device. The server records diagnostic events and expires inactive sessions after 90 seconds.

Stationary Android Chrome testing worked with the page visible and screen awake. Locking the phone or switching apps interrupted updates. Moving-bus and iPhone tests remain pending.

[Phone testing and deployment guide](phase1-testing.md)

## Help verify S-9

[Explore the catalogue](catalogue/README.md) · [Download the blank checklist](catalogue/S-9-checklist.pdf)

If you ride or work on S-9 towards Jadavpur, use the checklist to flag missing stops, local names and changes in order. What do passengers call the stop after Dhapa? Does the Chingrighata boarding point change during the day?

Proposed corrections stay separate from the original order. Run `node catalogue/export-test.mjs` to regenerate the draft stop list and map geometry from the stored snapshot.

The [S-9 source relation](https://www.openstreetmap.org/relation/15351819), stop data and OpenStreetMap road geometry are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
