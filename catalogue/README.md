# Phase 2 route source review

**S-9 is an unverified draft.** The [blank checklist](S-9-checklist.pdf) covers one direction only. Keep completed forms private.

The [OSM snapshot](snapshots/osm-relation-15351819-v19-2026-12-27.json) and extracted S-9 stop data are © OpenStreetMap contributors, available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [OpenStreetMap attribution](https://www.openstreetmap.org/copyright). The draft SQL extracts ordered stop names and node IDs. The separate review notes contain proposed corrections only.

## S-9 review notes

For a local rebuild, apply [s9-review.sql](s9-review.sql) once after the S-9 draft import described below. This creates the owner-only `catalogue.review_notes` table and loads 12 notes dated 27 December 2026. Each note cites its sources and refers to revision 1. Stop positions count from 1. Central Park and KBKC More have no assigned position. Confidence describes the name or interpretation only. External references do not establish permission to reuse their datasets. S-9 remains a draft awaiting independent verification.

```sql
select n.stop_position, p.canonical_name as imported_name, n.topic,
       n.proposed_name, n.confidence, n.rationale, n.source_urls
from catalogue.review_notes n
join catalogue.revisions r using (bus_number, variant, direction_key, revision)
left join catalogue.places p on p.place_key = r.place_keys[n.stop_position]
where n.bus_number = 'S-9' and n.revision = 1
order by n.stop_position, n.topic;
```

## Original research before import

The project owner approved a private, foreground-only prototype. The empty catalogue can be tested locally without importing data. This document reports research findings only. No route files have been copied into the project.

## Recommended candidate for review

[OpenStreetMap relation 15351819](https://www.openstreetmap.org/relation/15351819) describes S-9 from Salt Lake Karunamoyee to Jadavpur. At the time of review, all 33 stop members were named nodes. The [WBTC city list](https://wbtconline.in/wbtc-city-bus-routes) lists S-9 in the opposite direction. The route number and terminals are plausible, but this comparison establishes neither stop order nor current service. The second S-9 record found in the region lacked explicit stops, platforms and way members. No return or road geometry is proposed.

The first step after approval would be a local draft of one direction using the OSM relation's own ordered stop members. Record the object version, retrieval date, snapshot reference, licence, attribution and changes. Inspect the actual ordering, missing links and provenance. Leave uncertain coordinates and geometry absent. Keep the draft outside verified results pending independent review.

## Options

| Source | Coverage and limits | Recommendation |
| --- | --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Overpass](https://overpass-api.de/) | ODbL 1.0. Individual relations can represent a single direction. Member order and service status require review. | Use a small, separately attributed draft. |
| [Calcutta Transport](https://github.com/arkodeepg/calcutta-transport) | Its [bus source notes](https://github.com/arkodeepg/calcutta-transport/blob/main/sources/SOURCES_bus.md) describe mixed rights, Bus-O-Pedia inputs and inferred reversals. | Avoid a bulk import. The project's open data licence cannot supply the written Bus-O-Pedia permission required by the PRD. |
| [WBTC](https://wbtconline.in/wbtc-city-bus-routes) | Official reference for route numbers and terminals. No explicit reuse licence established here. | Cross-check only pending rights confirmation. |

© OpenStreetMap contributors. [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Preserve the attribution and a licence link in future displays and exports. Keep route data separate from ride data.

## Coverage check

Aggregate Overpass queries on 27 December 2026 used the regional bounding box documented in [Calcutta Transport's source notes](https://github.com/arkodeepg/calcutta-transport/blob/main/sources/SOURCES_bus.md). This area extends beyond Kolkata. The queries counted 451 bus relations, 416 with ref, from and to, and four with those tags and at least three explicit stop or platform members. These are relation counts. Incomplete or differently tagged records can be missed. The following queries return counts only.

```overpass
[out:json][timeout:30];
rel["route"="bus"](22.3,88.0,23.1,88.7)->.b;
.b out count;
rel.b["ref"]["from"]["to"]->.d;
.d out count;
rel.d(if:count_by_role("stop")+count_by_role("platform")>=3);
out count;
```

```overpass
[out:json][timeout:20];
rel(15351819)->.r;
node(r.r:"stop")->.s;
.s out count;
node.s["name"];
out count;
```

## Local verification

Run `npm run test:catalogue` from the repository root with dependencies installed. The four groups use disposable PostgreSQL instances and explicitly fake tokens. They check an empty private schema, missing evidence, ordered places, independent directions, loops, variants, withdrawals and history. The earlier tracker migration is loaded without its hosted cron extension. No credentials are needed.

## Review and correction procedure

1. Confirm source scope before adding records. Record the evidence reference, reviewer, attribution and use restrictions. For the private prototype, limit access to the project owner and keep the location test separate.
2. Enter approved place versions and aliases. Keep a stable key for each place version, including separate keys for distinct places with the same name. Add point coordinates only with evidence and verification dates.
3. Prepare an ordered revision per variant and direction with an explicit source. Choose a real pilot route later using overlapping tester journeys. Confirm present service, aliases, both endpoints and travel order independently with a rider in each supported direction. The owner still needs to designate a verifier. Never generate the reverse from the outbound sequence.
4. Append a verified revision with reviewer and date only after checks. Record a path reference only when the versioned geometry is independently verified. The database checks required fields. It cannot validate source truth or licence rights.
5. For corrections, append a new revision with the decision owner and reason. Use new source or place keys for changed evidence. A newer draft or withdrawal hides the earlier revision from the verified view until review. Check all affected variants when correcting a shared place or withdrawing a source.

Phase 2 remains open pending source selection and the agreed route verification gate. Participant recruitment, public pilot privacy settings, evaluation targets and a support contact remain undecided. No pilot launch is authorized.

## S-9 private draft imported 27 December 2026

The owner approved one direction for private staging. The local owner-only PGlite database is `private-db/`, initialized with the catalogue migration and [draft import](s9-osm-draft.sql). Its `draft` state means **awaiting independent verification**, and it does not appear in `catalogue.verified_order`. The database is excluded from Git. No hosted database or public application was changed.

The [retrieved OSM snapshot](snapshots/osm-relation-15351819-v19-2026-12-27.json) records relation 15351819 version 19 and the current member objects as retrieved on 27 December 2026. The relation version does not pin the separately versioned nodes; the snapshot preserves those retrieved versions. Its 33 named stop nodes are staged in member order, from Karunamoyee to Jadavpur 8B. The generic name “Bus stop” and all stop names, order, terminals and current service require independent review. The source includes road ways, but no route geometry, coordinates, return direction or aliases were imported into the catalogue. Original names were retained. © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

To rebuild this local catalogue from scratch, apply `supabase/migrations/202612270001_catalogue.sql` and then `catalogue/s9-osm-draft.sql` to a private PostgreSQL database with the `anon`, `authenticated` and `service_role` roles present. The import is a one-time transaction, not an idempotent sync. Do not apply it over an existing catalogue without checking for existing records.
