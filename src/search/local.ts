import type { Route } from "./search";
type Feed = {
  status: string;
  coordinates?: Record<string, [number, number]>;
  names: Record<string, string>;
  patterns: {
    number: string;
    agency: string;
    id: string;
    ids: string[];
    state: string;
  }[];
};
const files: Record<string, Feed> = import.meta.env.DEV
  ? import.meta.glob<Feed>("./gtfs.local.json", {
      eager: true,
      import: "default",
    })
  : {};
const feed = files["./gtfs.local.json"];
export const local: Route[] = [];
if (feed) {
  if (feed.status !== "Awaiting verification")
    throw Error("Unexpected feed status");
  const stops = new Map(
    Object.entries(feed.names).map(([id, name]) => [
      id,
      { id, name, aliases: [] },
    ]),
  );
  for (const { ids, state, ...route } of feed.patterns) {
    if (state !== "draft") throw Error("Expected draft");
    local.push({ ...route, stops: ids.map((id) => stops.get(id)!) });
  }
  local.sort((a, b) =>
    a.number.localeCompare(b.number, "en", { numeric: true }),
  );
}

export const pilots = ["46B", "S-9"];
export function pointsFor(route: Route) {
  if (!pilots.includes(route.number)) return;
  const points: [number, number][] = [];
  for (const stop of route.stops) {
    const point = stop.id && feed?.coordinates?.[stop.id];
    if (
      !point ||
      !Number.isFinite(point[0]) ||
      !Number.isFinite(point[1]) ||
      Math.abs(point[0]) > 85 ||
      Math.abs(point[1]) > 180
    )
      return;
    points.push(point);
  }
  return points.length ? points : undefined;
}
