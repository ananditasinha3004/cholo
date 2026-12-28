# Cholo guide

[Back to Cholo](README.md)

[Search Kolkata buses](https://cholo.ananditaa.xyz/) or open the [invitation-only tracker](https://kolkata-bus-phase1.onrender.com/). The hosted preview includes saved routes, recent searches and stop suggestions. Try **46B** or search from **Sealdah Railway Station** to **Lake Town**. Use **Report error** to flag a problem with a particular direction.

**Draft data.** Bus positions and arrival times are simulated. All route data is awaiting independent verification. A fresh clone includes the 33-stop S-9 draft from Karunamoyee to Jadavpur 8B. The hosted site defaults to the unofficial Kolkata feed with 2,399 bus route IDs, 2,442 trip patterns and 8,720 stop IDs. The catalogue selector also offers the separate S-9 draft.

## Try Cholo locally

Use Node.js 22.12 or later and npm. Keep the development server on localhost.

```sh
git clone https://github.com/ananditasinha3004/cholo.git
cd cholo
npm ci
npm run search
```

The browser opens `/search.html`. Search for **S9** by bus number or try **Dhapa** to **Ruby** under **Journey planner**. Enter one stop to see all routes serving it. With two stops, Cholo checks the order. Swapping Dhapa and Ruby shows the missing return direction in the included draft.

### Journey planner and nearby stops

With the local Kolkata catalogue, try **Sealdah Railway Station** to **Salt Lake Stadium**. The planner groups direct and one-change journeys and sorts each by stops travelled. The first five connections use distinct change stops. Use **Change at** to see the options at one stop or all connections. Expand a connection to see both route cards. Changes require different bus numbers and the same stop ID in the correct order on both routes. The planner keeps the shortest option per pair of route patterns. It excludes walking transfers and has no schedule or wait-time information. The single-route S-9 catalogue only supports direct journeys.

Under **Nearby**, enter a listed stop or choose **Use my location** for a one-time browser location request. Coordinates stay in memory on the device. Choose 500 m, 1 km or 2 km for straight-line distances. When a name covers several areas, choose a suggestion using its nearest listed landmark. These labels are inferred from catalogue coordinates. Results show the closest platform in range for each stop. **Start here** and **All buses at stop** retain only the listed platforms inside that radius. Swapping endpoints and repeating a recent search preserve the same selection.

### Stop suggestions

Under **Journey planner**, type a stop or landmark from the selected catalogue. Suggestions support aliases, word prefixes in any order and common abbreviations like “KPC hosp”. Try **শিয়ালদহ**, **লেক টাউন** or **Kolkata Airport**. Bengali names cover selected locations. Bus number search accepts Bengali digits, including **২১১**, and ranks exact labels first. Use the arrow keys and Enter or tap a suggestion. Escape closes the list. A **Similar spelling** suggestion requires explicit selection. With one listed endpoint filled in, **Direct route** indicates the stops appear in order in a draft route. This is not a live service guarantee. The waiting-stop picker uses the same name matching within a single route.

### Recent searches and saved routes

**Recent searches** keeps the last five successful bus, stop or journey searches per catalogue in this browser. Open the list to repeat a search, remove one with × or clear the current catalogue’s list. Repeating a search moves it to the top. Blocked storage limits history to this tab. Reload can restore a recent search. Browser Back closes open map controls before returning to results. History excludes GPS, map pins and unsubmitted text.

Choose **Save route** on a result to bookmark that direction. **Saved routes** lists favourites for the selected catalogue. **Back to search results** restores the previous search. Choose **Saved · Remove** to forget a route.

Favourites store the catalogue, route ID, bus number and endpoints only in this browser. They do not save your search terms, waiting point or GPS position. If storage is blocked, changes last only in the open tab. A route with a changed ID or endpoints may no longer appear.

## Preview a ride

Choose **View stop map** and then **Preview ride**. For a planned trip you can start at the suggested boarding stop and see where to get off. Tap a grouped marker to zoom in.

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

The map preview never requests GPS. Search history and waiting points stay in the browser. Streets are off initially. **Load streets**, **Select on map** and starting a preview request tiles for the visible area from OpenStreetMap. The draft stops remain available if tiles fail. Review the [tile policy](https://operations.osmfoundation.org/policies/tiles/) before wider use.

## Report a route error

Choose **Report error** beside **Save route** on the result for the affected direction. Select the problem and, if relevant, the numbered stop. For a missing stop, give its name and where it belongs. Leave personal details and private addresses out of the note. **Submit report** confirms the save with a reference. You can close a slow submission. Until the page reloads, reopening that direction recovers the unconfirmed draft. **Try again** reuses the same reference for an unchanged report.

### Hosted reports

The Render API accepts submissions from the search page and validates directions and stops against the same pinned catalogue. The first submission can take a minute while the service wakes up. Reports go to a private Neon Postgres table named `route_reports` in the `cholo-reports` project. Only the submission endpoint is public. Reports never change routes automatically. The API accepts ten new reports per minute across the service. It removes reports older than 30 days on startup, on submission and hourly while running.

For owner review in the Neon SQL editor, run the following query. To mark a row reviewed, set its `reviewed` field to true in the table editor.

```sql
SELECT id, created_at, report FROM route_reports
WHERE NOT reviewed AND created_at > now() - interval '30 days'
ORDER BY created_at DESC;
```

### Local reports

When running `npm run search`, reports go to a local review inbox on the computer running the preview. There is no operator notification or hosted submission. The preview accepts same-origin submissions on localhost, validates the route against its catalogue, and allows ten new reports per minute. It has no HTTP inbox reader. The inbox is separate from the GPS pilot and excludes search history, waiting pins and device location. Reports are stored as local files under `~/.cholo/route-reports` with owner-only permissions. Anyone with access to that computer account can read them. Reports expire after 30 days. Cleanup runs on access, on server start and hourly while the preview runs.

From the Cholo folder use `npm run reports` to inspect the queue privately. Use `npm run reports -- review REFERENCE` to mark a report reviewed or `npm run reports -- delete REFERENCE` to remove it. Replace REFERENCE with the eight-character code or a longer unique ID prefix. A review never changes the route. Verify the affected direction independently and use the [catalogue correction procedure](catalogue/README.md#review-and-correction-procedure) for actual changes.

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
| `npm run test:search` | S-9 fixture, stop suggestions, favourites, recent searches, road geometry, distance and ETA |
| `npm run test:reports` | Local submission, retry, validation, review, expiry and mobile forms with a disposable inbox |
| `npm run phone` | Simulated phone location and tracker API in Chrome and WebKit |
| `npm run smoke:search` | Mobile search, saved routes, history and maps, with additional sharing and ride checks when the local feed is available |
| `npm run build` | Type checking and production builds for the tracker and Kolkata search |

Install the WebKit browser with `npx playwright install webkit` if needed. Run `CHOLO_PREVIEW_URL=https://cholo.ananditaa.xyz/ npm run smoke:search` to repeat the simulated planner checks against the hosted site. The custom domain opens the planner at `/`. The Render hostname keeps the invitation-only tracker at `/`. Both serve the planner at `/search.html`.

The optional development file `src/search/gtfs.local.json` is ignored by Git. When present, its catalogue opens by default and the selector lets you return to the S-9 draft. The full local continuity check covers 2,442 trip patterns and 69,918 sections. That check skips automatically without the file. Keep source downloads, private feeds, completed forms and credentials out of the repository.

## Production catalogue

The build verifies the [India GTFS Kolkata download](https://github.com/reclaimchennai/India_GTFS/blob/main/west-bengal/README.md) by SHA-256 before extracting bus data. The source states no upstream licence. This unofficial preview is for public-interest use. Road estimates in `catalogue/kolkata/roads.json.gz` use the Geofabrik Eastern Zone extract, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Set `KOLKATA_ZIP` to the same pinned archive for offline builds.

The reporting service runs `npm ci --include=dev && node catalogue/kolkata/build.mjs --server` then `node_modules/.bin/tsx feedback/server.ts` with a server-only `DATABASE_URL`. Deploy the same feed version to both services.

## Phone testing

The separate invitation-only tracker measures update reliability. Run `npm run dev` to preview its interface. Physical testing requires HTTPS, a configured `VITE_TRACKER_URL` and an invitation. Coordinates stay on the device. The server records diagnostic events and expires inactive sessions after 90 seconds.

Stationary Android Chrome testing worked with the page visible and screen awake. Locking the phone or switching apps interrupted updates. Moving-bus and iPhone tests remain pending.

[Phone testing and deployment guide](phase1-testing.md)

## Help verify S-9

[Explore the catalogue](catalogue/README.md) · [Download the blank checklist](catalogue/S-9-checklist.pdf)

If you ride or work on S-9 towards Jadavpur, use the checklist to flag missing stops, local names and changes in order. What do passengers call the stop after Dhapa? Does the Chingrighata boarding point change during the day?

Proposed corrections stay separate from the original order. Run `node catalogue/export-test.mjs` to regenerate the draft stop list and map geometry from the stored snapshot.

The [S-9 source relation](https://www.openstreetmap.org/relation/15351819), stop data and OpenStreetMap road geometry are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
