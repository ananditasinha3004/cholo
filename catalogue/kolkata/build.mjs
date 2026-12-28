import { parse } from "csv-parse/sync";
import { unzipSync } from "fflate";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import assert from "node:assert/strict";

const digest =
  "c4f14ab0a6da671a1ffb2cf8d26790d8e457b68b7b843af5a4bf276da5215e76";
async function download() {
  for (const url of [
    "https://maps.reclaim.city/gtfs/kolkata.zip",
    "https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/west-bengal/kolkata/all-modes.zip",
  ]) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (createHash("sha256").update(bytes).digest("hex") === digest)
        return bytes;
    } catch {
      continue;
    }
  }
  throw Error("Could not verify the pinned Kolkata feed");
}
const bytes = process.env.KOLKATA_ZIP
  ? readFileSync(process.env.KOLKATA_ZIP)
  : await download();
assert.equal(createHash("sha256").update(bytes).digest("hex"), digest);
const zip = unzipSync(bytes);
const rows = (name) =>
  parse(zip[name + ".txt"], {
    columns: true,
    bom: true,
    skip_empty_lines: true,
  });
const routes = new Map(
  rows("routes")
    .filter((r) => r.route_type === "3")
    .map((r) => [r.route_id, r]),
);
const trips = new Map();
const shapes = Object.create(null);
for (const { route_id: id, trip_id: trip, shape_id: shape } of rows("trips")) {
  const r = routes.get(id);
  if (!r) continue;
  if (shape) shapes[shape] = [];
  trips.set(trip, {
    number: r.route_short_name,
    agency: r.agency_id,
    id,
    trip,
    shape,
    ids: [],
    state: "draft",
  });
}
for (const s of rows("stop_times"))
  trips.get(s.trip_id)?.ids.push([+s.stop_sequence, s.stop_id]);
const patterns = [...trips.values()];
const used = new Set();
for (const p of patterns) {
  p.ids = p.ids.sort((a, b) => a[0] - b[0]).map((a) => a[1]);
  for (const id of p.ids) used.add(id);
}
const names = Object.create(null),
  coordinates = Object.create(null);
for (const s of rows("stops"))
  if (used.has(s.stop_id)) {
    names[s.stop_id] = s.stop_name;
    coordinates[s.stop_id] = [+s.stop_lat, +s.stop_lon];
  }
assert.deepEqual(
  [routes.size, trips.size, Object.keys(names).length],
  [2399, 2442, 8720],
);
const data = { status: "Awaiting verification", patterns, names };
if (process.argv.includes("--server")) {
  writeFileSync("feedback/directions.json", JSON.stringify(data));
} else {
  for (const s of rows("shapes"))
    shapes[s.shape_id]?.push([
      +s.shape_pt_sequence,
      +s.shape_pt_lat,
      +s.shape_pt_lon,
    ]);
  for (const [id, list] of Object.entries(shapes)) {
    if (list.length < 2) delete shapes[id];
    else shapes[id] = list.sort((a, b) => a[0] - b[0]).map((a) => a.slice(1));
  }
  const roads = JSON.parse(
    gunzipSync(readFileSync("catalogue/kolkata/roads.json.gz")),
  );
  const groups = [];
  for (const [i, p] of patterns.entries()) {
    p.group = Math.floor(i / 32);
    const group = (groups[p.group] ??= Object.create(null));
    const entries = Object.entries(roads.patches[p.trip] ?? {});
    group[p.trip] = {
      path: shapes[p.shape],
      estimate: roads.estimates[p.trip],
      gaps: entries.length
        ? Object.fromEntries(
            entries.map(([i, key]) => [i, roads.roadSections[key]]),
          )
        : undefined,
    };
  }
  groups.forEach((g, i) =>
    writeFileSync(
      "dist/roads-c4f14ab0-" + i + ".gz",
      gzipSync(JSON.stringify(g)),
    ),
  );
  // Store each platform ID only once. Preserve its exact value for transfers,
  // reporting and history when reconstructing the list in the browser.
  const platforms = Object.keys(names);
  const lookup = new Map(platforms.map((id, i) => [id, i]));
  const compact = {
    status: data.status,
    platforms: platforms.map((id) => [id, names[id], ...coordinates[id]]),
    patterns: patterns.map(({ ids, shape, ...p }) => ({
      ...p,
      ids: ids.map((id) => lookup.get(id)),
    })),
  };
  writeFileSync(
    "dist/stops-c4f14ab0-v2.gz",
    gzipSync(JSON.stringify(compact), { level: 9 }),
  );
}
