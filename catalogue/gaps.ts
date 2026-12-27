// Export missing legs using exactly the same matcher as the search preview.
import { readFileSync, writeFileSync } from "node:fs";
import { replayPaths } from "../src/search/road";
import osm from "../src/search/s9-map.json";
import draft from "../src/search/s9.json";
const feed = JSON.parse(readFileSync("src/search/gtfs.local.json", "utf8"));
const data = [];
function collect(
  trip: string,
  ids: string[],
  points: [number, number][],
  paths: [number, number][][],
) {
  const road = replayPaths(points, paths);
  const missing = road.slice(1).map((s) => !s.incoming);
  if (!missing.some(Boolean) || missing.every(Boolean)) return;
  data.push({ trip, ids, missing, anchors: road.map((r) => r.point) });
}
for (const p of feed.patterns) {
  const shape = feed.shapes[p.shape];
  if (shape)
    collect(
      p.trip,
      p.ids,
      p.ids.map((id: string) => feed.coordinates[id]),
      [shape],
    );
}
collect(
  "osm-15351819",
  draft.stops.map((_, i) => "osm-" + i),
  osm.points as [number, number][],
  osm.paths as [number, number][][],
);
writeFileSync(
  "../phase2b/gaps.json",
  JSON.stringify({ data, osm: osm.points }),
);
