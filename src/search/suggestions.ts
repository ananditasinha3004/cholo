import type { Route } from "./search";

const shortForms = new Map([
  ["stn", "station"],
  ["rly", "railway"],
  ["hosp", "hospital"],
  ["univ", "university"],
  ["rd", "road"],
  ["jct", "junction"],
  ["ctr", "centre"],
  ["center", "centre"],
  ["xing", "crossing"],
]);

function words(value: string) {
  return (value.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(
    (word) => shortForms.get(word) ?? word,
  );
}

function variant(value: string) {
  const tokens = words(value);
  return { tokens, compact: tokens.join("") };
}

export function indexStops(routes: Route[]) {
  const names = new Map<string, Set<string>>();
  for (const { stops } of routes)
    for (const { name, aliases } of stops) {
      let labels = names.get(name);
      if (!labels) {
        labels = new Set([name]);
        names.set(name, labels);
      }
      for (const alias of aliases) labels.add(alias);
    }
  return [...names].map(([name, labels]) => ({
    name,
    variants: [...labels].map(variant),
  }));
}

// Walk in route order (or backwards for From). Never infer a reverse service.
export function directStops(routes: Route[], other: string, origin: boolean) {
  const matching = new Set<string>();
  if (!other.trim()) return matching;
  const anchor = other.trim().toLowerCase();
  for (const { stops } of routes) {
    let found = false;
    for (let n = 0; n < stops.length; n++) {
      const name = stops[origin ? stops.length - 1 - n : n].name;
      if (name.toLowerCase() === anchor) found = true;
      else if (found) matching.add(name);
    }
  }
  return matching;
}

// One missing, extra, changed or transposed character. Suggestions only.
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return near(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

export function suggest(
  index: ReturnType<typeof indexStops>,
  value: string,
  direct = new Set<string>(),
) {
  const { tokens, compact } = variant(value);
  if (!compact) return [];
  const matches = [];
  for (const { name, variants } of index) {
    let rank = Infinity;
    for (const v of variants) {
      if (v.compact === compact) rank = 0;
      else if (v.compact.startsWith(compact)) rank = Math.min(rank, 1);
      else if (tokens.every((t) => v.tokens.some((w) => w.startsWith(t))))
        rank = Math.min(rank, 2);
      else if (v.compact.includes(compact)) rank = Math.min(rank, 3);
      else if (
        compact.length >= 5 &&
        (near(compact, v.compact) ||
          (tokens.length === 1 && v.tokens.some((w) => near(compact, w))))
      )
        rank = Math.min(rank, 4);
    }
    if (Number.isFinite(rank))
      matches.push({ name, rank, direct: direct.has(name), close: rank === 4 });
  }
  return matches.sort(
    (a, b) =>
      Number(a.close) - Number(b.close) ||
      Number(b.rank === 0) - Number(a.rank === 0) ||
      Number(b.direct) - Number(a.direct) ||
      a.rank - b.rank ||
      a.name.length - b.name.length ||
      a.name.localeCompare(b.name),
  );
}
