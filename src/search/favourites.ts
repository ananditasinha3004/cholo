import { useEffect, useState } from "react";
import type { Route } from "./search";

const storageKey = "cholo.savedRoutes.v1";

// A route number alone can represent both directions and multiple variants.
export function routeKey(route: Route, gtfs: boolean) {
  return JSON.stringify([
    gtfs ? "gtfs" : "osm",
    route.id,
    route.number,
    route.stops[0].original ?? route.stops[0].name,
    route.stops.at(-1)?.original ?? route.stops.at(-1)?.name,
  ]);
}

function readSaved() {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (Array.isArray(data) && data.every((id) => typeof id === "string"))
      return { ids: new Set<string>(data), temporary: false };
  } catch {
    // Browsers can block storage or contain a damaged entry.
  }
  return { ids: new Set<string>(), temporary: true };
}

export function useFavourites() {
  const [saved, setSaved] = useState(readSaved);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setSaved(readSaved());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function toggle(id: string) {
    const ids = new Set(saved.ids);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    try {
      if (ids.size) localStorage.setItem(storageKey, JSON.stringify([...ids]));
      else localStorage.removeItem(storageKey);
      setSaved({ ids, temporary: false });
    } catch {
      setSaved({ ids, temporary: true });
    }
  }
  return { ...saved, toggle };
}
