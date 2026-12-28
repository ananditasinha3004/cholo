import { catalogueStops, localAliases } from "./places";
import type { Route } from "./search";
import type { GapPaths } from "./road";
import osmRoads from "./s9-roads.json";
import osmMap from "./s9-map.json";
import draft from "./s9.json";
export const osmRoute: Route = {
  ...draft,
  stops: draft.stops.map((s) => ({
    ...s,
    aliases: [...s.aliases, ...localAliases(s.name)],
  })),
  id: "osm-15351819",
};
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
    group?: number;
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
async function compressed(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw Error("Download unavailable");
  return new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
type Roads = {
  path?: [number, number][];
  estimate?: [number, number][][];
  gaps?: GapPaths;
};
const groups = new Map<string, number>();
const downloads = new Map<number, Promise<Record<string, Roads>>>();
const geometry = new Map<string, Roads>();
export async function loadRoads(route: Route) {
  const id = route.id;
  if (!id) return;
  const group = groups.get(id);
  if (group === undefined) return;
  try {
    const pending =
      downloads.get(group) ?? compressed("/roads-c4f14ab0-" + group + ".gz");
    downloads.set(group, pending);
    const data = (await pending)[id];
    if (!data) throw Error("Missing roads");
    geometry.set(id, data);
    if (data.path) paths.set(route, data.path);
  } catch (error) {
    downloads.delete(group);
    throw error;
  }
}
async function hostedFeed(): Promise<Feed | undefined> {
  try {
    const data = await compressed("/stops-c4f14ab0-v2.gz");
    if (
      data.patterns.length !== 2442 ||
      data.platforms.length !== 8720 ||
      data.status !== "Awaiting verification"
    )
      throw Error("Incomplete catalogue");
    const names: Feed["names"] = {},
      coordinates: NonNullable<Feed["coordinates"]> = {};
    for (const [id, name, lat, lng] of data.platforms) {
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng))
        throw Error("Invalid platform");
      names[id] = name;
      coordinates[id] = [lat, lng];
    }
    for (const pattern of data.patterns) {
      if (pattern.state !== "draft" || !pattern.ids.length)
        throw Error("Invalid pattern");
      pattern.ids = pattern.ids.map((i: number) => data.platforms[i][0]);
    }
    return { status: data.status, patterns: data.patterns, names, coordinates };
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
  const stops = catalogueStops(feed.names, feed.coordinates!);
  for (const { ids, state, trip, shape, group, ...route } of feed.patterns) {
    if (state !== "draft") throw Error("Expected draft");
    const pattern = {
      ...route,
      id: trip ?? route.id,
      stops: ids.map((id) => stops.get(id)!),
    };
    local.push(pattern);
    if (group !== undefined) groups.set(pattern.id, group);
    const path = feed.shapes?.[shape ?? route.id];
    if (path) paths.set(pattern, path);
  }
  const order = new Intl.Collator("en", { numeric: true });
  local.sort((a, b) => order.compare(a.number, b.number));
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
  return route.id
    ? (geometry.get(route.id)?.estimate ?? feed?.estimates?.[route.id])
    : undefined;
}

export function patchesFor(route: Route): GapPaths | undefined {
  if (route === osmRoute) return osmRoads as unknown as GapPaths;
  if (route.id && geometry.has(route.id)) return geometry.get(route.id)?.gaps;
  const index = route.id && feed?.patches?.[route.id];
  const sections = feed?.roadSections;
  if (!index || !sections) return;
  return Object.fromEntries(
    Object.entries(index).map(([i, key]) => [i, sections[key]]),
  );
}
