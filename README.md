# Cholo

Cholo is a prototype for finding buses in Kolkata. The goal is to help passengers find a bus that serves their stops in the right order and see when another rider has recently reported it nearby.

## What works today

**Phase 1 · Phone testing**

The invitation-only test measures how reliably a phone browser sends updates. Location coordinates stay on the device. The server records diagnostic events and expires inactive sessions after 90 seconds. In stationary Android Chrome tests, updates were reliable with the page visible and the screen awake. Locking the phone or switching apps interrupted them. In-transit and iPhone testing are still pending.

[Phone testing and deployment guide](phase1-testing.md)

**Phase 2 · Route catalogue**

The first draft covers 33 stops on S-9 from Karunamoyee to Jadavpur 8B. It is **awaiting independent verification**. Proposed corrections are stored separately from the original stop order. The return direction and live bus tracking are still unavailable.

[Explore the catalogue](catalogue/README.md) · [Download the S-9 checklist](catalogue/S-9-checklist.pdf)

**Phase 3 · Local search preview**

After installing dependencies, run `npm run search` to open `/search.html`. Search for S9 or try Dhapa to Ruby, then swap stops to check the missing return direction. Enter just one stop to find buses serving it. The repository includes only the OpenStreetMap S-9 draft. Every result is marked **Awaiting verification**.

The preview can also read a separately prepared local GTFS draft from `src/search/gtfs.local.json`. This ignored file is optional. Keep the source downloads and generated data private. When available, the local catalogue opens by default and you can switch back to the OpenStreetMap draft. The preview uses no location or hosted services and is excluded from the phone test production build.

Run `npm run test:search` to compare the fixture with a disposable catalogue and test all stop pairs. Run `npm run smoke:search` with Chrome and Playwright WebKit installed for mobile browser checks. Regenerate the fixture with `node catalogue/export-test.mjs` from the repository root. Proposed corrections stay separate.

**Phase 4 · Local stop maps**

With the private draft installed, choose 46B or S-9 under Test maps and open a direction. The optional `coordinates` field maps stop IDs to numeric latitude and longitude pairs. Missing coordinates leave the ordered list available. All stops and directions remain **Awaiting verification**. No route line or live buses are shown.

Zoom in for stop numbers. Tap the map or choose a stop to set a temporary waiting point. Closing the map clears it. The preview never requests device location. Street tiles are off by default. Choosing Load streets requests the visible map area from OpenStreetMap, including when you pan or zoom. See the [tile policy](https://operations.osmfoundation.org/policies/tiles/) before any wider use. Keep the development server on localhost.

## Run locally

With Node.js and npm installed, clone the repository and run the checks from its root.

```sh
git clone https://github.com/ananditasinha3004/cholo.git
cd cholo
npm ci
npm test
npm run test:catalogue
npm run build
```

The automated tests use simulated data and disposable databases. They need no hosted credentials. Run `npm run dev` to preview the interface. A phone test requires a configured `VITE_TRACKER_URL`, an HTTPS deployment and an invitation. See the [setup guide](phase1-testing.md) for details.

## Help check S-9

If you regularly ride or work on S-9 towards Jadavpur, use the blank checklist to flag missing stops, names and changes in order. Two questions remain open. What do passengers call the stop after Dhapa? Does the Chingrighata boarding point change during the day?

Keep completed forms, personal travel details, local databases and credentials out of this public repository.

## Route data

The [S-9 source relation](https://www.openstreetmap.org/relation/15351819) and extracted stop data are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
