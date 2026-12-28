import { resolveNames } from "./suggestions";
import { digits } from "./places";
export type Stop = {
  original?: string;
  name: string;
  aliases: string[];
  id?: string;
};
export type Route = {
  number: string;
  stops: Stop[];
  agency?: string;
  id?: string;
};
export type Query = { recentId?: string } & (
  | { mode: "number"; number: string; exact?: boolean }
  | {
      mode: "places";
      from: string;
      to: string;
      fromIds?: string[];
      toIds?: string[];
    }
  | { mode: "stop"; value: string; ids?: string[] }
);
export const key = (s: string) =>
  digits(s)
    .toLowerCase()
    .replace(/[\s-]+/g, "");
export const literalNumber = (s: string) =>
  digits(s)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^এসি/, "ac")
    .replace(/^এস/, "s")
    .replace(/^ই(?=[ -]?\d)/, "e")
    .replace(/বি$/, "b")
    .replace(/এ$/, "a")
    .replace(/সি$/, "c");
export const numberKey = (s: string) => key(literalNumber(s));
// Keep numeric services such as 21-1 and 211 distinct. S-9, S9 and S 9
// remain shorthand for the same service.
export const serviceKey = (s: string) =>
  /^\d+[ -]\d/.test(literalNumber(s)) ? literalNumber(s) : numberKey(s);
export const numberRank = (number: string, input: string) =>
  literalNumber(number) === literalNumber(input)
    ? 0
    : serviceKey(number) === serviceKey(input)
      ? 1
      : numberKey(number).startsWith(numberKey(input))
        ? 2
        : 3;
export type Leg = { route: Route; start: number; end: number };
export type Journey = Leg & { second?: Leg };
export const lengthOf = (leg: Leg) => leg.end - leg.start;

function belongs(s: Stop, name: string, ids?: string[]) {
  return s.name === name && (!ids?.length || (!!s.id && ids.includes(s.id)));
}
function plan(
  routes: Route[],
  from: string,
  to: string,
  fromIds?: string[],
  toIds?: string[],
) {
  const direct: Journey[] = [];
  const arrivals = new Map<string, Leg[]>();
  const departures: Leg[] = [];
  for (const route of routes) {
    let start = -1;
    let best: Leg | undefined;
    const outgoing: Leg[] = [];
    route.stops.forEach((stop, end) => {
      if (belongs(stop, from, fromIds)) start = end;
      else if (start >= 0) {
        const leg = { route, start, end };
        if (belongs(stop, to, toIds)) {
          if (!best || lengthOf(leg) < lengthOf(best)) best = leg;
          start = -1;
        } else if (stop.id) outgoing.push(leg);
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
      if (belongs(stop, to, toIds)) end = i;
      else if (belongs(stop, from, fromIds)) end = -1;
      else if (end > i && stop.id) departures.push({ route, start: i, end });
    }
  }
  const changes = new Map<Route, Map<Route, Leg & { second: Leg }>>();
  const total = (j: Leg & { second: Leg }) => lengthOf(j) + lengthOf(j.second);
  for (const second of departures) {
    const id = second.route.stops[second.start].id!;
    for (const first of arrivals.get(id) ?? []) {
      if (serviceKey(first.route.number) === serviceKey(second.route.number))
        continue;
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
    const term = numberKey(query.number);
    if (!term) return "Enter a bus number.";
    const matches = routes
      .filter((r) =>
        query.exact
          ? literalNumber(r.number) === literalNumber(query.number)
          : numberKey(r.number).includes(term),
      )
      .sort(
        (a, b) =>
          numberRank(a.number, query.number) -
          numberRank(b.number, query.number),
      )
      .map((route) => ({ route, start: 0, end: route.stops.length - 1 }));
    return matches.length ? matches : "No matching bus in the test catalogue.";
  }
  const resolve = (value: string) => resolveNames(routes, value);
  if (query.mode === "stop") {
    if (!key(query.value)) return "Enter a stop name.";
    const names = resolve(query.value);
    if (names.size > 1)
      return "Several stops match. Choose a more specific stop.";
    const matches = routes.flatMap((route) => {
      const start = route.stops.findIndex(
        (s) =>
          names.has(s.name) &&
          (!query.ids?.length || (!!s.id && query.ids.includes(s.id))),
      );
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
  const journeys = plan(routes, a, b, query.fromIds, query.toIds);
  return journeys.length
    ? journeys
    : "No direct bus or one-change journey in this direction in the test catalogue.";
}
