import { indexStops, suggest } from "./suggestions";
type Stop = { name: string; aliases: string[]; id?: string };
export type Route = {
  number: string;
  stops: Stop[];
  agency?: string;
  id?: string;
};
export type Query =
  | { mode: "number"; number: string }
  | { mode: "places"; from: string; to: string }
  | { mode: "stop"; value: string };
export const key = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");
export function search(routes: Route[], query: Query) {
  if (query.mode === "number") {
    const term = key(query.number);
    if (!term) return "Enter a bus number.";
    const matches = routes
      .filter((r) => key(r.number).includes(term))
      .sort(
        (a, b) =>
          Number(key(b.number) === term) - Number(key(a.number) === term),
      )
      .map((route) => ({ route, start: 0, end: route.stops.length - 1 }));
    return matches.length ? matches : "No matching bus in the test catalogue.";
  }
  const stops = new Set(routes.flatMap((r) => r.stops));
  function resolve(value: string) {
    const term = key(value);
    const exact = new Set<string>(),
      partial = new Set<string>();
    for (const s of stops) {
      if (s.name === value.trim()) return new Set([s.name]);
      for (const n of [s.name, ...s.aliases]) {
        const v = key(n);
        if (v === term) exact.add(s.name);
        else if (v.includes(term)) partial.add(s.name);
      }
    }
    if (exact.size || partial.size) return exact.size ? exact : partial;
    // Accept abbreviated or reordered words but never choose a spelling correction.
    const matches = suggest(indexStops(routes), value).filter((m) => !m.close);
    return new Set(
      matches
        .filter((m) => matches[0].rank !== 0 || m.rank === 0)
        .map((m) => m.name),
    );
  }
  if (query.mode === "stop") {
    if (!key(query.value)) return "Enter a stop name.";
    const names = resolve(query.value);
    const matches = routes.flatMap((route) => {
      const start = route.stops.findIndex((s) => names.has(s.name));
      return start < 0 ? [] : [{ route, start, end: start }];
    });
    return matches.length ? matches : "Unknown stop in the test catalogue.";
  }
  if (!key(query.from) || !key(query.to)) return "Enter both stops.";
  const from = resolve(query.from),
    to = resolve(query.to);
  if (!from.size || !to.size)
    return (
      "Unknown " +
      (!from.size ? "starting stop" : "destination") +
      " in the test catalogue. Choose a listed stop."
    );
  if (from.size > 1 || to.size > 1)
    return "Several stops match. Choose a more specific stop.";
  const [a] = from,
    [b] = to;
  if (a === b) return "Choose two different stops.";
  const matches = routes.flatMap((route) => {
    const start = route.stops.findIndex((s) => s.name === a);
    const end = route.stops.findIndex((s, i) => i > start && s.name === b);
    return start >= 0 && end > start ? [{ route, start, end }] : [];
  });
  return matches.length
    ? matches.sort((a, b) => a.end - a.start - (b.end - b.start))
    : "No direct bus in this direction in the test catalogue.";
}
