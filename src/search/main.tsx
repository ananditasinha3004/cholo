import { Nearby } from "./Nearby";
import { PlaceInput } from "./PlaceInput";
import { indexStops, resolveNames } from "./suggestions";
import { useHistory, queryTitle, remember } from "./recent";
import { routeKey, useFavourites } from "./favourites";
import { SharingPreview } from "./sharing";
import { RouteReport } from "./RouteReport";
import { RouteMap } from "./RouteMap";
import { local, osmRoute } from "./local";
import { visitSearch } from "./navigation";
import {
  useMemo,
  useState,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";

import {
  numberKey,
  numberRank,
  search,
  lengthOf,
  type Journey,
  type Query,
  type Route,
} from "./search";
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
const modes = [
  { id: "planner", label: "Journey planner" },
  { id: "number", label: "Bus number" },
  { id: "nearby", label: "Nearby" },
] as const;
const osm = [osmRoute];
function App() {
  const [gtfs, setGtfs] = useState(local.length > 0);
  const routes = gtfs ? local : osm;
  const [report, setReport] = useState<Route | null>(null);
  const [mode, setMode] = useState<(typeof modes)[number]["id"]>("planner");
  const [changes, setChanges] = useState(false);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [number, setNumber] = useState("");
  const [fromIds, setFromIds] = useState<string[]>(),
    [toIds, setToIds] = useState<string[]>();
  const [nearStart, setNearStart] = useState("");
  // Focus the newly mounted destination before the next input event. A
  // delayed callback can steal focus after a rider starts editing From.
  const focusDestination = useRef(false);
  useLayoutEffect(() => {
    if (mode !== "planner" || !focusDestination.current) return;
    focusDestination.current = false;
    document
      .querySelector<HTMLInputElement>(".fields .placeField:last-of-type input")
      ?.focus();
  }, [mode]);
  const [via, setVia] = useState("");
  const planningTrip = mode === "planner" && !!from.trim() && !!to.trim();
  const [selection, setSelection] = useState<{
    query: Query;
    result: ReturnType<typeof search>;
  } | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const saved = useFavourites();
  const history = useHistory(gtfs);
  const [recentOpen, setRecentOpen] = useState(false);
  function revealResults() {
    queueMicrotask(() => {
      document
        .querySelector<HTMLElement>(".results h2")
        ?.focus({ preventScroll: true });
      document.querySelector(".results")?.scrollIntoView({ block: "start" });
    });
  }
  function runSearch(next: Query, restore = false) {
    setVia("");
    setRecentOpen(false);
    setLimit(10);
    const result = search(routes, next);
    setChanges(typeof result !== "string" && !!result[0]?.second);
    setSelection({ query: next, result });
    setShowSaved(false);
    if (typeof result !== "string" && !restore) {
      const recentId = next.recentId ?? crypto.randomUUID();
      history.update(remember(history.items, { ...next, recentId }));
      visitSearch(recentId);
    }
    if (restore) return;
    if (
      typeof result === "string" &&
      result.startsWith("Several") &&
      next.mode !== "number"
    ) {
      const origin =
        next.mode === "places"
          ? resolveNames(routes, next.from).size > 1
          : !!from.trim();
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLInputElement>(
          origin
            ? ".fields .placeField:first-child input"
            : ".fields .placeField:last-of-type input",
        );
        field?.blur();
        field?.focus();
        field?.scrollIntoView({ block: "center" });
      });
    } else revealResults();
  }
  function repeat(next: Query, restore = false) {
    setMode(next.mode === "number" ? "number" : "planner");
    if (next.mode === "number") setNumber(next.number);
    else {
      setFromIds(next.mode === "places" ? next.fromIds : next.ids);
      setToIds(next.mode === "places" ? next.toIds : undefined);
      setFrom(next.mode === "places" ? next.from : next.value);
      setTo(next.mode === "places" ? next.to : "");
    }
    runSearch(next, restore);
  }
  const restore = useEffectEvent(() => {
    const item = history.items.find(
      (q) => q.recentId && q.recentId === window.history.state?.searchId,
    );
    if (item) repeat(item, true);
    else resetResults();
  });
  useEffect(() => {
    if (window.history.state?.searchId) restore();
    const onRestore = () => restore();
    window.addEventListener("cholo-restore", onRestore);
    return () => window.removeEventListener("cholo-restore", onRestore);
  }, []);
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
  const all = useMemo<Journey[] | string>(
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
  const planning = submitted?.mode === "places" && Array.isArray(all);
  const filtered =
    planning && Array.isArray(all)
      ? all.filter((j) => !!j.second === changes)
      : all;
  const transfers = new Map<string, Journey[]>();
  if (planning && Array.isArray(all))
    for (const j of all) {
      if (!j.second) continue;
      const stop = j.second.route.stops[j.second.start].name;
      if (!transfers.has(stop)) transfers.set(stop, []);
      transfers.get(stop)!.push(j);
    }
  const grouped = planning && changes && !via;
  const result = grouped
    ? [...transfers.values()].map((j) => j[0])
    : planning && changes && via !== "*"
      ? (transfers.get(via) ?? [])
      : filtered;
  const visibleCount = grouped ? Math.max(5, limit - 5) : limit;
  const similarStart =
    submitted?.mode === "number" && Array.isArray(result)
      ? result.findIndex(
          (j) => numberRank(j.route.number, submitted.number) > 1,
        )
      : -1;
  const direct = Array.isArray(all) ? all.filter((j) => !j.second).length : 0;
  function options(list: string[], input: string) {
    const term = numberKey(input);
    return list
      .filter((n) => numberKey(n).includes(term))
      .sort((a, b) => numberRank(a, input) - numberRank(b, input))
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
        otherIds={origin ? toIds : fromIds}
        change={(value) => {
          (origin ? setFrom : setTo)(value);
          if (value !== (origin ? from : to))
            (origin ? setFromIds : setToIds)(undefined);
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
        <span>Kolkata · Preview</span>
      </header>
      <SharingPreview>
        <div className="layout">
          <div className="finder">
            <div className="hero">
              <h1>Find a bus</h1>
              <p>Explore Kolkata by bus</p>
            </div>
            {import.meta.env.PROD && !local.length && (
              <p role="alert">
                Kolkata catalogue unavailable. Showing the S-9 draft.{" "}
                <a href="/search.html">Retry</a>
              </p>
            )}
            <form
              className="planner"
              onSubmit={(e) => {
                e.preventDefault();
                if (mode === "nearby") return;
                runSearch(
                  mode === "planner"
                    ? planningTrip
                      ? {
                          mode: "places",
                          from: from.trim(),
                          to: to.trim(),
                          fromIds,
                          toIds,
                        }
                      : {
                          mode: "stop",
                          value: from.trim() || to.trim(),
                          ids: from.trim() ? fromIds : toIds,
                        }
                    : { mode: "number", number: number.trim() },
                );
              }}
            >
              <p className="previewNotice">
                Routes are being checked. Bus movement and arrival times are
                simulated.
              </p>
              <nav aria-label="Search mode">
                {modes.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={mode === id}
                    onClick={() => {
                      if (mode === id) return;
                      setNearStart("");
                      setMode(id);
                      resetResults();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {mode === "nearby" ? (
                <Nearby
                  key={String(gtfs)}
                  initial={nearStart}
                  routes={routes}
                  index={names}
                  choose={(name, board, ids) => {
                    if (!board) repeat({ mode: "stop", value: name, ids });
                    else {
                      focusDestination.current = true;
                      setMode("planner");
                      setFrom(name);
                      setFromIds(ids);
                      if (to === name) {
                        setTo("");
                        setToIds(undefined);
                      }
                      resetResults();
                    }
                  }}
                />
              ) : (
                <>
                  {mode === "planner" ? (
                    <div className="fields">
                      {field(true)}
                      <button
                        className="swap"
                        type="button"
                        aria-label="Swap stops"
                        onClick={() => {
                          setFrom(to);
                          setFromIds(toIds);
                          setToIds(fromIds);
                          setTo(from);
                          resetResults();
                        }}
                      >
                        ⇅
                      </button>
                      {field(false)}
                      <p>
                        Enter one stop to see buses there or two to plan a trip.
                        Try English or বাংলা.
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
                      <datalist id="numbers">
                        {options(numbers, number)}
                      </datalist>
                    </label>
                  )}
                  <button className="submit">
                    {planningTrip ||
                    (mode === "planner" && !from.trim() && !to.trim())
                      ? "Plan journey"
                      : "Search buses"}{" "}
                    <span>→</span>
                  </button>
                </>
              )}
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
                      repeat({ mode: "number", number: bus, exact: true });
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
                onClick={() => {
                  if (mode === "nearby") setMode("planner");
                  setShowSaved(!showSaved);
                  revealResults();
                }}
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
            {local.length > 0 && (
              <div className="source">
                <select
                  aria-label="Catalogue"
                  value={gtfs ? "gtfs" : "osm"}
                  onChange={(e) => {
                    setNearStart("");
                    setGtfs(e.target.value === "gtfs");
                    setRecentOpen(false);
                    resetResults();
                    setFrom("");
                    setFromIds(undefined);
                    setToIds(undefined);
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
          </div>
          <div className="results">
            <div className="heading">
              <h2 tabIndex={-1}>
                {showSaved
                  ? "Saved routes"
                  : submitted
                    ? typeof result === "string"
                      ? "Search results"
                      : planning
                        ? "Journey options"
                        : result.length + " results"
                    : gtfs
                      ? "Explore S-9"
                      : "Test route"}
              </h2>
              <small>Awaiting verification</small>
            </div>
            {planning && Array.isArray(all) && (
              <>
                <nav className="filters">
                  {["Direct", "1 change"].map((label, i) => {
                    const count = i ? transfers.size : direct;
                    return (
                      <button
                        key={label}
                        disabled={!count}
                        aria-pressed={changes === !!i}
                        onClick={() => {
                          setChanges(!!i);
                          setVia("");
                          setLimit(10);
                        }}
                      >
                        {label} ({count}
                        {i ? " stops" : ""})
                      </button>
                    );
                  })}
                </nav>
                {changes && (
                  <label className="via">
                    Change at
                    <select
                      value={via}
                      onChange={(e) => {
                        setVia(e.target.value);
                        setLimit(10);
                      }}
                    >
                      <option value="">Fewest stops per transfer</option>
                      <option value="*">
                        All connections ({all.length - direct})
                      </option>
                      {[...transfers].map(([name, options]) => (
                        <option key={name} value={name}>
                          {name} ({options.length})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <p className="note">
                  {changes
                    ? "Fewest stops first. Connections and wait times are unverified."
                    : "Fewest stops first. Timetables are unavailable."}
                </p>
              </>
            )}
            <section aria-live="polite">
              {showSaved && !favourites.length ? (
                <article>
                  No saved routes in this catalogue yet. Choose “Save route” on
                  a bus to keep that direction here.
                </article>
              ) : typeof result === "string" ? (
                <article>
                  {result}
                  {submitted?.mode === "places" &&
                    result.startsWith("No direct") && (
                      <button
                        className="locate"
                        onClick={() => {
                          setNearStart(submitted.from);
                          setMode("nearby");
                          resetResults();
                          requestAnimationFrame(() =>
                            document
                              .querySelector(".near")
                              ?.scrollIntoView({ block: "start" }),
                          );
                        }}
                      >
                        Explore stops near {submitted.from}
                      </button>
                    )}
                </article>
              ) : (
                result
                  .slice(
                    0,
                    showSaved ? undefined : submitted ? visibleCount : 2,
                  )
                  .map((journey, index) => {
                    const { second } = journey;
                    const cards = (second ? [journey, second] : [journey]).map(
                      ({ route, start, end }, leg) => {
                        const id = routeKey(route, gtfs);
                        const stored = saved.ids.has(id);
                        const { stops } = route;
                        const trip = submitted?.mode === "places";
                        return (
                          <article key={JSON.stringify(submitted) + id}>
                            {second && (
                              <div className="leg">
                                {leg ? "2 · Change to" : "1 · Board"}{" "}
                                {route.number} towards {stops.at(-1)?.name}
                              </div>
                            )}
                            <div className="meta">
                              <span>
                                {gtfs
                                  ? "GTFS · " + route.agency
                                  : "OpenStreetMap"}
                              </span>
                              <small>Awaiting verification</small>
                            </div>
                            <div className="route">
                              <b>{route.number}</b>
                              <div>
                                <strong>
                                  {trip
                                    ? "Towards " + stops.at(-1)?.name
                                    : stops[0].name +
                                      " → " +
                                      stops.at(-1)?.name}
                                </strong>
                                <p>
                                  {trip
                                    ? "Ride " +
                                      (end - start) +
                                      (end - start === 1 ? " stop" : " stops")
                                    : stops.length + " stops"}
                                  {!gtfs && " · One direction only"}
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
                                Board at <strong>{stops[start].name}</strong>{" "}
                                and get off at{" "}
                                <strong>{stops[end].name}</strong> after{" "}
                                {end - start}{" "}
                                {end - start === 1 ? "stop" : "stops"}.
                              </div>
                            )}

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
                                <span aria-hidden="true">
                                  {stored ? "★" : "☆"}
                                </span>{" "}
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
                            <RouteMap
                              trip={trip}
                              route={route}
                              start={start}
                              end={end}
                            />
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
                              Test data only. Service and stop order are
                              unverified.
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
                      },
                    );
                    if (!second)
                      return index === similarStart && similarStart > 0
                        ? [
                            <h3 key="similar" className="similar">
                              Similar numbers
                            </h3>,
                            ...cards,
                          ]
                        : cards;
                    const changeStop = second.route.stops[second.start].name;
                    const alternatives =
                      (transfers.get(changeStop)?.length ?? 1) - 1;
                    return (
                      <div
                        key={JSON.stringify([
                          submitted,
                          journey.route.id,
                          second.route.id,
                        ])}
                        className="connectionGroup"
                      >
                        <details className="connection">
                          <summary className="overview">
                            <strong>
                              {journey.route.number} → {second.route.number}
                            </strong>{" "}
                            · {lengthOf(journey) + lengthOf(second)} stops
                            <span>
                              Board at{" "}
                              <b>{journey.route.stops[journey.start].name}</b> ·{" "}
                              {lengthOf(journey)}{" "}
                              {lengthOf(journey) === 1 ? "stop" : "stops"}
                            </span>
                            <span>
                              Change at{" "}
                              <b>{second.route.stops[second.start].name}</b> ·{" "}
                              {lengthOf(second)}{" "}
                              {lengthOf(second) === 1 ? "stop" : "stops"}
                            </span>
                            <span>
                              Get off at{" "}
                              <b>{second.route.stops[second.end].name}</b>
                            </span>
                          </summary>
                          {cards}
                        </details>
                        {grouped && alternatives > 0 && (
                          <button
                            className="alternatives"
                            onClick={() => {
                              setVia(changeStop);
                              setLimit(10);
                              revealResults();
                            }}
                          >
                            See {alternatives} more via {changeStop}
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
              {submitted &&
                typeof result !== "string" &&
                result.length > visibleCount && (
                  <button onClick={() => setLimit(limit + 10)}>
                    Show more results
                  </button>
                )}
            </section>
          </div>
        </div>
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
