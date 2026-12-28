import { useEffect, useId, useMemo, useState, useRef } from "react";
import { directStops, suggest, type indexStops } from "./suggestions";
import type { Route } from "./search";

export function PlaceInput({
  nearby = false,
  origin,
  routes,
  index,
  value,
  other,
  otherIds,
  change,
}: {
  nearby?: boolean;
  origin: boolean;
  routes: Route[];
  index: ReturnType<typeof indexStops>;
  value: string;
  other: string;
  otherIds?: string[];
  change: (value: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const container = useRef<HTMLDivElement>(null);
  // Wait for click, since collapsing on blur shifts the button during a tap.
  useEffect(() => {
    if (!open) return;
    function dismiss(event: MouseEvent) {
      if (!container.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("click", dismiss);
    return () => document.removeEventListener("click", dismiss);
  }, [open]);
  const direct = useMemo(
    () =>
      open ? directStops(routes, other, origin, otherIds) : new Set<string>(),
    [routes, other, origin, open, otherIds],
  );
  const results = useMemo(
    () => (open ? suggest(index, value, direct).slice(0, 8) : []),
    [index, value, direct, open],
  );
  const visible = open && !!value.trim();
  const label = nearby ? "Search around a stop" : origin ? "From" : "To";
  function close() {
    setOpen(false);
    setActive(-1);
  }
  function pick(name: string) {
    change(name);
    close();
  }

  return (
    <div className="placeField" ref={container}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        autoComplete="off"
        aria-expanded={visible && !!results.length}
        aria-controls={visible && results.length ? id + "-list" : undefined}
        aria-activedescendant={
          visible && results[active] ? id + "-" + active : undefined
        }
        placeholder={
          origin ? "Starting stop or landmark" : "Destination (optional)"
        }
        value={value}
        maxLength={160}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          change(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Tab") close();
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
          if (e.key === "Enter" && visible && results[active]) {
            e.preventDefault();
            pick(results[active].name);
          } else if (e.key === "Enter") close();
          if (
            (e.key === "ArrowDown" || e.key === "ArrowUp") &&
            results.length
          ) {
            e.preventDefault();
            setOpen(true);
            const next =
              e.key === "ArrowDown"
                ? (active + 1) % results.length
                : active <= 0
                  ? results.length - 1
                  : active - 1;
            setActive(next);
            requestAnimationFrame(() =>
              document
                .getElementById(id + "-" + next)
                ?.scrollIntoView({ block: "nearest" }),
            );
          }
        }}
      />
      {visible &&
        (results.length ? (
          <div
            className="placeOptions"
            role="listbox"
            aria-label={label + " suggestions"}
            id={id + "-list"}
          >
            {results.map(({ name, direct, close }, i) => (
              <div
                key={name}
                role="option"
                id={id + "-" + i}
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(name)}
              >
                <span>{name}</span>
                {close ? (
                  <span>Similar spelling</span>
                ) : (
                  direct && <span>Direct route</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="placeHint" role="status">
            No matching stop or landmark in this catalogue. Try a shorter name.
          </div>
        ))}
    </div>
  );
}
