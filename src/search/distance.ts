import type { Route } from "./search";
type Point = [number, number];
type Location = { id?: string; name: string; point: Point; buses: Set<string> };
export function locations(
  routes: Route[],
  pointsFor: (r: Route) => Point[] | undefined,
) {
  const stops = new Map<string, Location>();
  for (const route of routes) {
    const points = pointsFor(route);
    if (!points) continue;
    route.stops.forEach(({ name, id }, i) => {
      const point = points[i];
      if (!point) return;
      const key = id ?? JSON.stringify([name, point]);
      const item = stops.get(key) ?? {
        id,
        name,
        point,
        buses: new Set<string>(),
      };
      item.buses.add(route.number);
      stops.set(key, item);
    });
  }
  return [...stops.values()];
}
export function metres([lat, lng]: Point, [a, b]: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a - lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(a * rad) *
      Math.sin(((b - lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function closest(stops: Location[], center: Point, radius: number) {
  const groups = new Map<
    string,
    { name: string; distance: number; ids: string[]; buses: Set<string> }
  >();
  for (const { id, name, point, buses } of stops) {
    const d = metres(center, point);
    if (d > radius) continue;
    const row = groups.get(name) ?? {
      name,
      distance: d,
      ids: [] as string[],
      buses: new Set<string>(),
    };
    if (id) row.ids.push(id);
    row.distance = Math.min(row.distance, d);
    buses.forEach((n) => row.buses.add(n));
    groups.set(name, row);
  }
  return [...groups.values()].sort((a, b) => a.distance - b.distance);
}
