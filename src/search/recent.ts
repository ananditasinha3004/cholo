import { useEffect, useState } from "react";
import { key, serviceKey, type Query } from "./search";

function valid(value: unknown): value is string {
  return typeof value === "string" && value.length <= 160 && !!key(value);
}

function ids(value: unknown): string[] | undefined {
  return Array.isArray(value) &&
    value.length &&
    value.length <= 100 &&
    value.every(valid)
    ? value
    : undefined;
}

export function decodeHistory(raw: string | null): Query[] {
  const list: unknown = JSON.parse(raw ?? "[]");
  if (!Array.isArray(list)) return [];
  const queries: Query[] = [];
  for (const item of list) {
    const before = queries.length;
    if (item?.mode === "number" && valid(item.number))
      queries.push({
        mode: "number",
        number: item.number,
        ...(item.exact === true ? { exact: true } : {}),
      });
    if (item?.mode === "stop" && valid(item.value))
      queries.push({
        mode: "stop",
        value: item.value,
        ...(ids(item.ids) ? { ids: item.ids } : {}),
      });
    if (item?.mode === "places" && valid(item.from) && valid(item.to))
      queries.push({
        mode: "places",
        from: item.from,
        to: item.to,
        ...(ids(item.fromIds) ? { fromIds: item.fromIds } : {}),
        ...(ids(item.toIds) ? { toIds: item.toIds } : {}),
      });
    if (queries.length > before && valid(item.recentId))
      queries[before].recentId = item.recentId;
    if (queries.length === 5) break;
  }
  return queries;
}

export function queryTitle(query: Query) {
  if (query.mode === "number") return "Bus " + query.number;
  if (query.mode === "stop") return "Stop · " + query.value;
  return query.from + " → " + query.to;
}

export function remember(list: Query[], query: Query) {
  const identity = (q: Query) =>
    JSON.stringify(
      q.mode === "places"
        ? [q.mode, key(q.from), key(q.to), q.fromIds, q.toIds]
        : q.mode === "stop"
          ? [q.mode, key(q.value), q.ids]
          : [q.mode, serviceKey(q.number)],
    );
  return [query, ...list.filter((q) => identity(q) !== identity(query))].slice(
    0,
    5,
  );
}

function load(name: string) {
  try {
    return {
      items: decodeHistory(localStorage.getItem(name)),
      temporary: false,
    };
  } catch {
    return { items: [] as Query[], temporary: true };
  }
}

export function useHistory(gtfs: boolean) {
  const name = "cholo.recent.v1." + (gtfs ? "gtfs" : "osm");
  const [history, setHistory] = useState(() => ({ [name]: load(name) }));
  const current = history[name] ?? load(name);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === null || e.key?.startsWith("cholo.recent.v1.")) {
        const updated = load(name);
        setHistory({ [name]: updated });
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [name]);
  function update(items: Query[]) {
    let temporary = false;
    try {
      if (items.length) localStorage.setItem(name, JSON.stringify(items));
      else localStorage.removeItem(name);
    } catch {
      temporary = true;
    }
    setHistory({ ...history, [name]: { items, temporary } });
  }
  return { ...current, update };
}
