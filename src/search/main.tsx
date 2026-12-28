import { PlaceInput } from "./PlaceInput";
import { indexStops } from "./suggestions";
import { useHistory, queryTitle, remember } from "./recent";
import { routeKey, useFavourites } from "./favourites";
import { SharingPreview } from "./sharing";
import { RouteReport } from "./RouteReport";
import { RouteMap } from "./RouteMap";
import { local, osmRoute } from "./local";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import { key, search, type Query, type Route } from "./search";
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
  const [report, setReport] = useState<Route | null>(null);
  const [places, setPlaces] = useState(true);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [number, setNumber] = useState("");
  const [selection, setSelection] = useState<{
    query: Query;
    result: ReturnType<typeof search>;
  } | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const saved = useFavourites();
  const history = useHistory(gtfs);
  const [recentOpen, setRecentOpen] = useState(false);
  function runSearch(next: Query) {
    setRecentOpen(false);
    setLimit(10);
    const result = search(routes, next);
    setSelection({ query: next, result });
    setShowSaved(false);
    if (typeof result !== "string")
      history.update(remember(history.items, next));
  }
  function repeat(next: Query) {
    setPlaces(next.mode !== "number");
    if (next.mode === "number") setNumber(next.number);
    else {
      setFrom(next.mode === "places" ? next.from : next.value);
      setTo(next.mode === "places" ? next.to : "");
    }
    runSearch(next);
  }
  const favourites = useMemo(
    () => routes.filter((route) => saved.ids.has(routeKey(route, gtfs))),
    [routes, saved.ids, gtfs],
  );
  const submitted = showSaved ? null : selection?.query;
  function resetResults() {
    setShowSaved(false);
    setSelection(null);
  }
  const [limit, setLimit] = useState(10);
  const names = useMemo(() => indexStops(routes), [routes]);
  const numbers = useMemo(
    () => Array.from(new Set(routes.map((r) => r.number))),
    [routes],
  );
  const result = useMemo(
    () =>
      showSaved
        ? favourites.map((route) => ({
            route,
            start: 0,
            end: route.stops.length - 1,
          }))
        : (selection?.result ??
          search(routes, { mode: "number", number: "S-9" })),
    [routes, selection, showSaved, favourites],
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
      <PlaceInput
        origin={origin}
        routes={routes}
        index={names}
        value={origin ? from : to}
        other={origin ? to : from}
        change={(value) => {
          (origin ? setFrom : setTo)(value);
          resetResults();
        }}
      />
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
        {import.meta.env.PROD && !local.length && (
          <p role="alert">
            Kolkata catalogue unavailable. Showing the S-9 draft.{" "}
            <a href="/search.html">Retry</a>
          </p>
        )}
        {local.length > 0 && (
          <div className="source">
            <select
              aria-label="Catalogue"
              value={gtfs ? "gtfs" : "osm"}
              onChange={(e) => {
                setGtfs(e.target.value === "gtfs");
                setRecentOpen(false);
                resetResults();
                setFrom("");
                setTo("");
                setNumber("");
              }}
            >
              <option value="gtfs">Kolkata GTFS · Draft</option>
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
            runSearch(
              places
                ? from.trim() && to.trim()
                  ? { mode: "places", from: from.trim(), to: to.trim() }
                  : { mode: "stop", value: from.trim() || to.trim() }
                : { mode: "number", number: number.trim() },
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
                  resetResults();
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
                  resetResults();
                }}
              >
                ⇅
              </button>
              {field(false)}
              <p>
                Enter one stop to find buses there, or two for a direct journey.
              </p>
            </div>
          ) : (
            <label>
              Bus number
              <input
                value={number}
                maxLength={160}
                autoComplete="off"
                list="numbers"
                placeholder="Try S-9"
                onChange={(e) => {
                  setNumber(e.target.value);
                  resetResults();
                }}
              />
              <datalist id="numbers">{options(numbers, number)}</datalist>
            </label>
          )}
          <button className="submit">
            Search buses <span>→</span>
          </button>
          <div className="history">
            {history.items.length > 0 ? (
              <>
                <button
                  type="button"
                  className="recentToggle"
                  aria-expanded={recentOpen}
                  onClick={() => setRecentOpen(!recentOpen)}
                >
                  Recent searches ({history.items.length}){" "}
                  <span aria-hidden="true">{recentOpen ? "−" : "+"}</span>
                </button>
                {recentOpen && (
                  <>
                    {history.items.map((item, i) => (
                      <div className="recentRow" key={JSON.stringify(item)}>
                        <button type="button" onClick={() => repeat(item)}>
                          {queryTitle(item)}
                        </button>
                        <button
                          type="button"
                          aria-label={"Remove " + queryTitle(item)}
                          onClick={() =>
                            history.update(
                              history.items.filter((_, j) => j !== i),
                            )
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <div className="historyInfo">
                      <span>
                        {history.temporary
                          ? "This tab only"
                          : "This browser only"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          history.update([]);
                          setRecentOpen(false);
                        }}
                      >
                        Clear recent searches
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="historyInfo">
                {history.temporary
                  ? "Recent searches stay in this tab."
                  : "Your last 5 successful searches stay in this browser."}
              </div>
            )}
          </div>
        </form>
        {gtfs && (
          <div className="pilots">
            Quick routes
            {["46B", "S-9"].map((bus) => (
              <button
                key={bus}
                onClick={() => {
                  repeat({ mode: "number", number: bus });
                }}
              >
                {bus}
              </button>
            ))}
          </div>
        )}
        <div className="favourites">
          <button
            type="button"
            aria-pressed={showSaved}
            onClick={() => setShowSaved(!showSaved)}
          >
            <span aria-hidden="true">★</span>{" "}
            {showSaved
              ? "Back to search results"
              : "Saved routes (" + favourites.length + ")"}
          </button>
          {saved.temporary && (
            <p role="status">
              Browser storage unavailable. Changes last only in this tab.
            </p>
          )}
          {showSaved && !saved.temporary && (
            <p>Saved in this browser for the selected catalogue.</p>
          )}
        </div>
        <div className="heading">
          <h2>
            {showSaved
              ? "Saved routes"
              : submitted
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
          {showSaved && !favourites.length ? (
            <article>
              No saved routes in this catalogue yet. Choose “Save route” on a
              bus to keep that direction here.
            </article>
          ) : typeof result === "string" ? (
            <article>{result}</article>
          ) : (
            result
              .slice(0, showSaved ? undefined : submitted ? limit : 2)
              .map(({ route, start, end }) => {
                const id = routeKey(route, gtfs);
                const stored = saved.ids.has(id);
                const { stops } = route;
                const trip = submitted?.mode === "places";
                return (
                  <article key={JSON.stringify(submitted) + id}>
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
                    <div className="routeTools">
                      <button
                        className="saveRoute"
                        type="button"
                        aria-label={
                          "Save route " +
                          route.number +
                          " towards " +
                          stops.at(-1)?.name
                        }
                        aria-pressed={stored}
                        onClick={() => saved.toggle(id)}
                      >
                        <span aria-hidden="true">{stored ? "★" : "☆"}</span>{" "}
                        {stored ? "Saved · Remove" : "Save route"}
                      </button>
                      <button
                        type="button"
                        className="reportRouteButton"
                        aria-haspopup="dialog"
                        aria-label={
                          "Report error on " +
                          route.number +
                          " towards " +
                          stops.at(-1)?.name
                        }
                        onClick={() => setReport(route)}
                      >
                        <svg
                          aria-hidden="true"
                          width="16"
                          height="16"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinejoin="round"
                        >
                          <path d="M3 18V3q3-2 7 0t7 0v9q-3 2-7 0t-7 0" />
                        </svg>
                        Report error
                      </button>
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
                        <>
                          <a href="https://github.com/reclaimchennai/India_GTFS/blob/main/west-bengal/README.md">
                            Kolkata GTFS · Unofficial feed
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
      {report && (
        <RouteReport
          route={report}
          gtfs={gtfs}
          onClose={() => setReport(null)}
        />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
