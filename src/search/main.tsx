import { useState } from "react";
import { createRoot } from "react-dom/client";
import draft from "./s9.json";
import { search, type Query } from "./search";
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
function App() {
  const [places, setPlaces] = useState(true);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [number, setNumber] = useState("");
  const [submitted, setSubmitted] = useState<Query | null>(null);
  const result = search(
    [draft],
    submitted ?? { mode: "number", number: draft.number },
  );
  function field(origin: boolean) {
    return (
      <label>
        {origin ? "From" : "To"}
        <input
          autoComplete="off"
          list="stops"
          placeholder={origin ? "Starting stop" : "Destination"}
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
      <h1>Find a bus</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(
            places ? { mode: "places", from, to } : { mode: "number", number },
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
            <datalist id="stops">
              {draft.stops.map((s) => (
                <option key={s.name} value={s.name} />
              ))}
            </datalist>
          </div>
        ) : (
          <label>
            Bus number
            <input
              value={number}
              placeholder="Try S-9"
              onChange={(e) => {
                setNumber(e.target.value);
                setSubmitted(null);
              }}
            />
          </label>
        )}
        <button className="submit">
          Search buses <span>→</span>
        </button>
      </form>
      <div className="heading">
        <h2>{submitted ? "Search results" : "Test route"}</h2>
        <small>Awaiting verification</small>
      </div>
      <section aria-live="polite">
        {typeof result === "string" ? (
          <article>{result}</article>
        ) : (
          result.map(({ route, start, end }) => {
            const { stops } = route;
            const trip = submitted?.mode === "places";
            return (
              <article key={JSON.stringify(submitted)}>
                <div className="route">
                  <b>{route.number}</b>
                  <div>
                    <strong>
                      {stops[0].name} → {stops.at(-1)?.name}
                    </strong>
                    <p>{stops.length} stops · One direction only</p>
                  </div>
                </div>
                {trip && (
                  <div className="trip">
                    Board at <strong>{stops[start].name}</strong> and get off at{" "}
                    <strong>{stops[end].name}</strong> after {end - start}{" "}
                    {end - start === 1 ? "stop" : "stops"}.
                  </div>
                )}
                <details open={trip}>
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
                        {i === 11 && " (name unknown)"}
                        {trip && i === start && <em>Board</em>}
                        {trip && i === end && <em>Get off</em>}
                      </li>
                    ))}
                  </ol>
                </details>
                <footer>
                  Test data only. Service and stop order are unverified.
                  <br />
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
                </footer>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
