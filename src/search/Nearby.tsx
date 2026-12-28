import { useState, useMemo, useRef, useEffect } from "react";
import { locations, closest } from "./distance";
import { pointsFor } from "./local";
import { PlaceInput } from "./PlaceInput";
import { search, type Route } from "./search";
import type { indexStops } from "./suggestions";

export function Nearby({
  initial = "",
  routes,
  index,
  choose,
}: {
  initial?: string;
  routes: Route[];
  index: ReturnType<typeof indexStops>;
  choose: (name: string, board: boolean, ids: string[]) => void;
}) {
  const stops = useMemo(() => locations(routes, pointsFor), [routes]);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (initial) find();
  }, [initial]);
  const [center, setCenter] = useState<{
    point: [number, number];
    label: string;
  }>();
  const [limit, setLimit] = useState(12);
  const [radius, setRadius] = useState(1000);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  function reset() {
    request.current++;
    setLimit(12);
    setCenter(undefined);
    setMessage("");
    setBusy(false);
  }
  function locate() {
    reset();
    const id = request.current;
    const fail = () => {
      if (id === request.current) {
        setMessage("Location unavailable. Search around a listed stop below.");
        setBusy(false);
      }
    };
    if (!navigator.geolocation) return fail();
    setBusy(true);
    setValue("");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (id !== request.current) return;
        setBusy(false);
        setCenter({
          point: [c.latitude, c.longitude],
          label: "Your location · ±" + Math.ceil(c.accuracy) + " m",
        });
      },
      fail,
      { timeout: 10000 },
    );
  }
  function find() {
    reset();
    const matches = search(routes, { mode: "stop", value });
    if (typeof matches === "string") {
      setMessage(matches);
      if (matches.startsWith("Several"))
        requestAnimationFrame(() => {
          const input = document.querySelector<HTMLInputElement>(".near input");
          input?.blur();
          input?.focus();
        });
      return;
    }
    const names = new Set(matches.map((m) => m.route.stops[m.start].name));
    if (names.size !== 1) return setMessage("Choose a more specific stop.");
    const anchor = stops.find((s) => names.has(s.name));
    if (!anchor) return setMessage("No coordinates available for this stop.");
    setCenter({ point: anchor.point, label: anchor.name });
  }
  const results = center ? closest(stops, center.point, radius) : [];
  return (
    <div className="near">
      <button type="button" className="locate" disabled={busy} onClick={locate}>
        {busy ? "Finding your position…" : "◎  Use my location"}
      </button>
      <p>Cholo uses your position once on this device and doesn’t save it.</p>
      <PlaceInput
        nearby
        origin
        routes={routes}
        index={index}
        value={value}
        other=""
        change={(v) => {
          reset();
          setValue(v);
        }}
      />
      <button
        className="submit"
        type="submit"
        onClick={(e) => {
          e.preventDefault();
          find();
        }}
      >
        Find nearby stops <span>→</span>
      </button>
      <div aria-live="polite">
        {message && <p>{message}</p>}
        {center && (
          <>
            <h2>{center.label}</h2>
            <nav>
              {[500, 1000, 2000].map((r) => (
                <button
                  type="button"
                  key={r}
                  aria-pressed={radius === r}
                  onClick={() => {
                    setRadius(r);
                    setLimit(12);
                  }}
                >
                  {r < 1000 ? "500 m" : r / 1000 + " km"}
                </button>
              ))}
            </nav>
            <p>
              Straight-line distances. Only platforms in range are included.
            </p>
            {!results.length && (
              <p>No stops in range. Try another stop or a wider radius.</p>
            )}
            {results.slice(0, limit).map(({ name, distance, buses, ids }) => (
              <div className="station" key={name}>
                <strong>{name}</strong> · {Math.round(distance)} m
                <p>
                  {[...buses].slice(0, 6).join(" · ")}
                  {buses.size > 6 ? " +" + (buses.size - 6) : ""}
                </p>
                <div>
                  <button type="button" onClick={() => choose(name, true, ids)}>
                    Start here
                  </button>
                  <button
                    type="button"
                    onClick={() => choose(name, false, ids)}
                  >
                    All buses at stop
                  </button>
                </div>
              </div>
            ))}
            {results.length > limit && (
              <button type="button" onClick={() => setLimit(limit + 12)}>
                Show more stops ({results.length - limit} left)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
