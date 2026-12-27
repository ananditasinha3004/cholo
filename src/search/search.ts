type Stop = { name: string; aliases: string[] };
export type Route = { number: string; stops: Stop[] };
export type Query =
  | { mode: "number"; number: string }
  | { mode: "places"; from: string; to: string };
const key = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");
export function search(routes: Route[], query: Query) {
  if (query.mode === "number") {
    const term = key(query.number);
    if (!term) return "Enter a bus number.";
    const matches = routes
      .filter((r) => key(r.number).includes(term))
      .map((route) => ({ route, start: 0, end: route.stops.length - 1 }));
    return matches.length ? matches : "No matching bus in the test catalogue.";
  }
  const stops = routes.flatMap((r) => r.stops);
  function resolve(value: string) {
    const term = key(value);
    const matches = (exact: boolean) =>
      new Set(
        stops
          .filter((s) =>
            [s.name, ...s.aliases].some((n) =>
              exact ? key(n) === term : key(n).includes(term),
            ),
          )
          .map((s) => s.name),
      );
    const exact = matches(true);
    return exact.size ? exact : matches(false);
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
    ? matches
    : "No direct bus in this direction in the test catalogue. Only the journey towards Jadavpur 8B is included.";
}
