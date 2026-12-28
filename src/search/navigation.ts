import { useEffect, useEffectEvent } from "react";

// The URL and history entries never contain a search term, GPS position or pin.
// An opaque ID refers only to an item still present in Recent searches.
type Page = { searchId?: string; layer?: string };
const stack = new Map<string, () => void>();
let current: Page = history.state ?? {};
let unwinding = false;

function onBack(e: PopStateEvent) {
  const target: Page = e.state ?? {};
  const previous = current;
  current = target;
  if (unwinding) {
    unwinding = false;
    return;
  }
  if (previous.layer && stack.has(previous.layer)) {
    const close = stack.get(previous.layer)!;
    stack.delete(previous.layer);
    close();
  }
  if (previous.searchId !== target.searchId)
    window.dispatchEvent(new Event("cholo-restore"));
}
window.addEventListener("popstate", onBack);

export function visitSearch(searchId: string) {
  current = { searchId };
  history.pushState(current, "");
}
export function useBackLayer(open: boolean, close: () => void) {
  const dismiss = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    const layer = crypto.randomUUID();
    stack.set(layer, () => dismiss());
    current = { ...current, layer };
    history.pushState(current, "");
    return () => {
      if (!stack.delete(layer)) return;
      // Explicit Close should consume the history entry too. A new view
      // (e.g. starting a preview) may already have replaced this one.
      queueMicrotask(() => {
        if (current.layer !== layer || unwinding) return;
        unwinding = true;
        history.back();
      });
    };
  }, [open]);
}
