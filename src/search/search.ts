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
export type Leg = { route: Route; start: number; end: number };
export type Journey = Leg & { second?: Leg };
export const lengthOf = (leg: Leg) => leg.end - leg.start;

function plan(routes: Route[], from: string, to: string) {
  const direct: Journey[] = [];
  const arrivals = new Map<string, Leg[]>();
  const departures: Leg[] = [];
  for (const route of routes) {
    let start = -1;
    let best: Leg | undefined;
    const outgoing: Leg[] = [];
    route.stops.forEach(({ name, id }, end) => {
      if (name === from) start = end;
      else if (start >= 0) {
        const leg = { route, start, end };
        if (name === to) {
          if (!best || lengthOf(leg) < lengthOf(best)) best = leg;
          start = -1;
        } else if (id) outgoing.push(leg);
      }
    });
    // A bus serving both endpoints is already represented in the direct list.
    if (best) {
      direct.push(best);
      continue;
    }
    for (const leg of outgoing) {
      const id = route.stops[leg.end].id!;
      const list = arrivals.get(id) ?? [];
      list.push(leg);
      arrivals.set(id, list);
    }
    let end = -1;
    for (let i = route.stops.length - 1; i >= 0; i--) {
      const stop = route.stops[i];
      if (stop.name === to) end = i;
      else if (stop.name === from) end = -1;
      else if (end > i && stop.id) departures.push({ route, start: i, end });
    }
  }
  const changes = new Map<Route, Map<Route, Leg & { second: Leg }>>();
  const total = (j: Leg & { second: Leg }) => lengthOf(j) + lengthOf(j.second);
  for (const second of departures) {
    const id = second.route.stops[second.start].id!;
    for (const first of arrivals.get(id) ?? []) {
      if (key(first.route.number) === key(second.route.number)) continue;
      const choices =
        changes.get(first.route) ?? new Map<Route, Leg & { second: Leg }>();
      const prev = choices.get(second.route);
      const option = { ...first, second };
      if (!prev || total(option) < total(prev))
        choices.set(second.route, option);
      changes.set(first.route, choices);
    }
  }
  return direct
    .sort((a, b) => lengthOf(a) - lengthOf(b))
    .concat(
      [...changes.values()]
        .flatMap((m) => [...m.values()])
        .sort((a, b) => total(a) - total(b)),
    );
}

export function search(routes: Route[], query: Query): Journey[] | string {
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
  const journeys = plan(routes, a, b);
  return journeys.length
    ? journeys
    : "No direct bus or one-change journey in this direction in the test catalogue.";
}
