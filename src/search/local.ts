import type { Route } from "./search";
import type { GapPaths } from "./road";
import osmRoads from "./s9-roads.json";
import osmMap from "./s9-map.json";
import draft from "./s9.json";
export const osmRoute: Route = { ...draft, id: "osm-15351819" };
type Feed = {
  status: string;
  patches?: Record<string, Record<number, number>>;
  roadSections?: [number, number][][];
  estimates?: Record<string, [number, number][][]>;
  shapes?: Record<string, [number, number][]>;
  coordinates?: Record<string, [number, number]>;
  names: Record<string, string>;
  patterns: {
    number: string;
    agency: string;
    id: string;
    trip?: string;
    shape?: string;
    ids: string[];
    state: string;
  }[];
};
const files: Record<string, string> = import.meta.env.DEV
  ? import.meta.glob<string>("./gtfs.local.json", {
      eager: true,
      query: "?raw",
      import: "default",
    })
  : {};
const raw = files["./gtfs.local.json"];
async function hostedFeed(): Promise<Feed | undefined> {
  try {
    const response = await fetch("/kolkata-c4f14ab0.json.gz", {
      signal: AbortSignal.timeout(90000),
    });
    if (!response.ok || !response.body) throw Error("Catalogue unavailable");
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    const data = await new Response(stream).json();
    if (data.patterns.length !== 2442) throw Error("Incomplete catalogue");
    return data;
  } catch {
    return undefined;
  }
}
const feed: Feed | undefined = import.meta.env.PROD
  ? await hostedFeed()
  : raw
    ? JSON.parse(raw)
    : undefined;
const paths = new Map<Route, [number, number][]>();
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
  for (const { ids, state, trip, shape, ...route } of feed.patterns) {
    if (state !== "draft") throw Error("Expected draft");
    const pattern = {
      ...route,
      id: trip ?? route.id,
      stops: ids.map((id) => stops.get(id)!),
    };
    local.push(pattern);
    const path = feed.shapes?.[shape ?? route.id];
    if (path) paths.set(pattern, path);
  }
  local.sort((a, b) =>
    a.number.localeCompare(b.number, "en", { numeric: true }),
  );
}

export const routeById = new Map([...local, osmRoute].map((r) => [r.id, r]));
export function pointsFor(route: Route) {
  if (route === osmRoute) return osmMap.points as [number, number][];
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

export function pathsFor(route: Route) {
  if (route === osmRoute) return osmMap.paths as [number, number][][];
  const path = paths.get(route);
  return path ? [path] : [];
}

export function estimateFor(route: Route) {
  return route.id ? feed?.estimates?.[route.id] : undefined;
}

export function patchesFor(route: Route): GapPaths | undefined {
  if (route === osmRoute) return osmRoads as unknown as GapPaths;
  const index = route.id && feed?.patches?.[route.id];
  const sections = feed?.roadSections;
  if (!index || !sections) return;
  return Object.fromEntries(
    Object.entries(index).map(([i, key]) => [i, sections[key]]),
  );
}
