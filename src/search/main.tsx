import { SharingPreview } from "./sharing";
import { RouteMap } from "./RouteMap";
import { local, osmRoute } from "./local";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import { key, search, type Query } from "./search";
import "./style.css";

function Bus() {
  return (
    <svg
      aria-hidden="true"
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
    >
      <rect x="5" y="3" width="22" height="23" rx="5" />
      <path d="M6 17h20M6 9h20M16 9v8M9 26v3m14-3v3M10 21h1m10 0h1M2 11v4m28-4v4M14 6h4" />
    </svg>
  );
}
const osm = [osmRoute];
function App() {
  const [gtfs, setGtfs] = useState(local.length > 0);
  const routes = gtfs ? local : osm;
  const [places, setPlaces] = useState(true);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [number, setNumber] = useState("");
  const [submitted, setSubmitted] = useState<Query | null>(null);
  const [limit, setLimit] = useState(10);
  const names = useMemo(
    () =>
      Array.from(
        new Set(routes.flatMap((r) => r.stops.map((s) => s.name))),
      ).sort(),
    [routes],
  );
  const numbers = useMemo(
    () => Array.from(new Set(routes.map((r) => r.number))),
    [routes],
  );
  const result = useMemo(
    () => search(routes, submitted ?? { mode: "number", number: "S-9" }),
    [routes, submitted],
  );
  function options(list: string[], input: string) {
    const term = key(input);
    return list
      .filter((n) => key(n).includes(term))
      .sort(
        (a, b) =>
          Number(key(b).startsWith(term)) - Number(key(a).startsWith(term)),
      )
      .slice(0, 60)
      .map((n) => <option key={n} value={n} />);
  }
  function field(origin: boolean) {
    return (
      <label>
        {origin ? "From" : "To"}
        <input
          autoComplete="off"
          list={origin ? "origins" : "destinations"}
          placeholder={origin ? "Starting stop" : "Destination (optional)"}
          value={origin ? from : to}
          onChange={(e) => {
            (origin ? setFrom : setTo)(e.target.value);
            setSubmitted(null);
          }}
        />
      </label>
    );
  }
  return (
    <main>
      <header>
        <strong>
          <Bus />
          Cholo
        </strong>
        <span>Kolkata · Test preview</span>
      </header>
      <SharingPreview>
        <h1>Find a bus</h1>
        {local.length > 0 && (
          <div className="source">
            <select
              aria-label="Catalogue"
              value={gtfs ? "gtfs" : "osm"}
              onChange={(e) => {
                setGtfs(e.target.value === "gtfs");
                setSubmitted(null);
                setFrom("");
                setTo("");
                setNumber("");
              }}
            >
              <option value="gtfs">Kolkata GTFS · Local draft</option>
              <option value="osm">S-9 · OpenStreetMap draft</option>
            </select>
            <p>
              {numbers.length.toLocaleString("en-IN")}{" "}
              {gtfs ? "route names" : "route"} ·{" "}
              {names.length.toLocaleString("en-IN")} stop names
            </p>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setLimit(10);
            setSubmitted(
              places
                ? from.trim() && to.trim()
                  ? { mode: "places", from, to }
                  : { mode: "stop", value: from.trim() || to }
                : { mode: "number", number },
            );
          }}
        >
          <nav>
            {["By stops", "By bus number"].map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={places === (i === 0)}
                onClick={() => {
                  setPlaces(i === 0);
                  setSubmitted(null);
                }}
              >
                {name}
              </button>
            ))}
          </nav>
          {places ? (
            <div className="fields">
              {field(true)}
              <button
                className="swap"
                type="button"
                aria-label="Swap stops"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                  setSubmitted(null);
                }}
              >
                ⇅
              </button>
              {field(false)}
              <datalist id="origins">{options(names, from)}</datalist>
              <datalist id="destinations">{options(names, to)}</datalist>
              <p>
                Enter one stop to find buses there, or two for a direct journey.
              </p>
            </div>
          ) : (
            <label>
              Bus number
              <input
                value={number}
                list="numbers"
                placeholder="Try S-9"
                onChange={(e) => {
                  setNumber(e.target.value);
                  setSubmitted(null);
                }}
              />
              <datalist id="numbers">{options(numbers, number)}</datalist>
            </label>
          )}
          <button className="submit">
            Search buses <span>→</span>
          </button>
        </form>
        {gtfs && (
          <div className="pilots">
            Quick routes
            {["46B", "S-9"].map((bus) => (
              <button
                key={bus}
                onClick={() => {
                  setPlaces(false);
                  setNumber(bus);
                  setSubmitted({ mode: "number", number: bus });
                  setLimit(10);
                }}
              >
                {bus}
              </button>
            ))}
          </div>
        )}
        <div className="heading">
          <h2>
            {submitted
              ? typeof result === "string"
                ? "Search results"
                : result.length + " results"
              : gtfs
                ? "Explore S-9"
                : "Test route"}
          </h2>
          <small>Awaiting verification</small>
        </div>
        <section aria-live="polite">
          {typeof result === "string" ? (
            <article>{result}</article>
          ) : (
            result
              .slice(0, submitted ? limit : 2)
              .map(({ route, start, end }, index) => {
                const { stops } = route;
                const trip = submitted?.mode === "places";
                return (
                  <article
                    key={String(gtfs) + JSON.stringify(submitted) + index}
                  >
                    <div className="meta">
                      <span>
                        {gtfs ? "GTFS · " + route.agency : "OpenStreetMap"}
                      </span>
                      <small>Awaiting verification</small>
                    </div>
                    <div className="route">
                      <b>{route.number}</b>
                      <div>
                        <strong>
                          {stops[0].name} → {stops.at(-1)?.name}
                        </strong>
                        <p>
                          {stops.length} stops{!gtfs && " · One direction only"}
                        </p>
                      </div>
                    </div>
                    {submitted?.mode === "stop" && (
                      <div className="trip">
                        Stops at <strong>{stops[start].name}</strong>
                      </div>
                    )}
                    {trip && (
                      <div className="trip">
                        Board at <strong>{stops[start].name}</strong> and get
                        off at <strong>{stops[end].name}</strong> after{" "}
                        {end - start} {end - start === 1 ? "stop" : "stops"}.
                      </div>
                    )}

                    <RouteMap route={route} start={start} end={end} />
                    <details open={trip && result.length === 1}>
                      <summary>View all {stops.length} stops</summary>
                      <ol>
                        {stops.map(({ name }, i) => (
                          <li
                            key={i}
                            className={
                              i < start || i > end
                                ? "outside"
                                : i === start || i === end
                                  ? "endpoint"
                                  : ""
                            }
                          >
                            <span>{i + 1}</span>
                            {name}
                            {!gtfs && i === 11 && " (name unknown)"}
                            {trip && i === start && <em>Board</em>}
                            {trip && i === end && <em>Get off</em>}
                          </li>
                        ))}
                      </ol>
                    </details>
                    <footer>
                      Test data only. Service and stop order are unverified.
                      <br />
                      {gtfs ? (
                        <a href="https://github.com/reclaimchennai/India_GTFS/blob/main/west-bengal/README.md">
                          Kolkata GTFS · Unofficial feed
                        </a>
                      ) : (
                        <>
                          <a href="https://www.openstreetmap.org/relation/15351819/history/19">
                            S-9 source · v19
                          </a>{" "}
                          · ©{" "}
                          <a href="https://www.openstreetmap.org/copyright">
                            OpenStreetMap contributors
                          </a>{" "}
                          ·{" "}
                          <a href="https://opendatacommons.org/licenses/odbl/1-0/">
                            ODbL
                          </a>
                        </>
                      )}
                    </footer>
                  </article>
                );
              })
          )}
          {submitted && typeof result !== "string" && result.length > limit && (
            <button onClick={() => setLimit(limit + 10)}>
              Show more results
            </button>
          )}
        </section>
      </SharingPreview>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
