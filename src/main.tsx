import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { metrics, type Reading } from "./metrics";
import "./style.css";

const endpoint = import.meta.env.VITE_TRACKER_URL;
const scenarios = [
  "Foreground",
  "Locked",
  "Background",
  "Weak signal",
  "Offline recovery",
  "Locked in transit",
  "Browser closed",
  "Manual stop",
];
type Reply = {
  id: string;
  state: string;
  now: number;
  started: number;
  until: number;
  events: Reading[];
  accepted: boolean;
};
async function api(action: string, data: object = {}): Promise<Reply> {
  if (!endpoint) throw Error("Test server is not configured.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...data }),
      signal: controller.signal,
    });
    if (res.status === 403)
      throw Error("Check your invitation or test site address.");
    if (!res.ok) throw Error();
    const r = await res.json();
    if (r.error)
      throw Error(
        r.error === "limit"
          ? "Hourly test limit reached."
          : "Run unavailable or removed.",
      );
    return r;
  } catch (e) {
    throw Error(
      e instanceof Error && /^(Check|Hourly|Run)/.test(e.message)
        ? e.message
        : "Server unreachable. Check your connection.",
    );
  } finally {
    clearTimeout(timeout);
  }
}
const stamp = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour12: false });
function App() {
  const [access, unlock] = useState(false),
    [code, setCode] = useState("");
  const [platform, setPlatform] = useState("Android Chrome"),
    [scenario, setScenario] = useState(scenarios[0]);
  const [localStop, markStopped] = useState(false);
  const [busy, setBusy] = useState(false),
    [message, say] = useState("");
  const [run, setRun] = useState<Reply>(),
    [report, show] = useState<Reply>();
  const [now, tick] = useState(Date.now()),
    [latest, setLatest] = useState<Reading>();
  const [online, connect] = useState(navigator.onLine);
  const [prior, remember] = useState(() => sessionStorage.getItem("run"));
  const [count, setCount] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      tick(Date.now());
      connect(navigator.onLine);
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  async function perform(task: () => Promise<void>) {
    setBusy(true);
    say("");
    try {
      await task();
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function start() {
    void perform(async () => {
      if (!navigator.geolocation)
        throw Error("Location unavailable. Use HTTPS on a supported phone.");
      sessionStorage.setItem("storageCheck", "ok");
      await new Promise<void>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(
          () => resolve(),
          (e) =>
            reject(
              Error(
                e.code === 1
                  ? "Location denied. No run started."
                  : "No location fix. Try again outdoors.",
              ),
            ),
          { timeout: 20000, enableHighAccuracy: true },
        ),
      );
      const r = await api("start", { code, scenario, platform });
      sessionStorage.setItem("run", r.id);
      remember(r.id);
      markStopped(false);
      setCount(0);
      setLatest(undefined);
      show(undefined);
      setRun(r);
      tick(Date.now());
    });
  }
  async function finish(id: string, stop: boolean) {
    if (stop) markStopped(true);
    setRun(undefined);
    await perform(async () => {
      const result = await api(stop ? "stop" : "results", { id });
      markStopped(false);
      show(result);
      if (result.state === "active")
        say("Server session still open. Stop it below or wait for expiry.");
    });
    if (!navigator.onLine)
      say(
        "Stopped locally. Server expires after 90 seconds without updates. Check again online.",
      );
  }
  useEffect(() => {
    if (!run) return;
    const id = run.id;
    let active = true,
      sending = false,
      watch: number,
      timer: number;
    let deadline = Date.now() + run.until - run.now,
      sent = 0,
      lastFix = 0,
      previous = 0,
      callbacks = 0,
      repeats = 0;
    let pending: Omit<Reading, "received"> | undefined,
      intervals: number[] = [];
    function clear() {
      active = false;
      navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", send);
      window.removeEventListener("online", send);
    }
    async function send() {
      if (!active || sending) return;
      if (Date.now() >= deadline) {
        clear();
        void finish(id, true);
        return;
      }
      if (
        !pending ||
        !navigator.onLine ||
        Date.now() - sent < 20000 ||
        Date.now() - pending.fix > 60000
      )
        return;
      sending = true;
      sent = Date.now();
      const sample = {
        ...pending,
        intervals: intervals.slice(),
        callbacks,
        repeats,
        hidden: document.hidden,
      };
      try {
        const r = await api("fix", { id, ...sample });
        if (!active) return;
        if (r.state !== "active") {
          clear();
          void finish(id, false);
          return;
        }
        deadline = Date.now() + r.until - r.now;
        if (r.accepted) {
          intervals.splice(0, sample.intervals.length);
          setLatest({ ...sample, received: r.now });
          setCount((n) => n + 1);
          say("");
          if (pending?.fix === sample.fix) pending = undefined;
        } else say("Reading rejected. Check automatic phone time and GPS.");
      } catch {
        if (active) say("Update unconfirmed. Waiting for a new connection.");
      } finally {
        sending = false;
      }
    }
    watch = navigator.geolocation.watchPosition(
      (p) => {
        if (!active) return;
        callbacks++;
        if (previous && intervals.length < 40)
          intervals.push(Date.now() - previous);
        previous = Date.now();
        if (p.timestamp <= lastFix) {
          repeats++;
          return;
        }
        lastFix = p.timestamp;
        pending = {
          fix: lastFix,
          accuracy: Math.round(p.coords.accuracy),
          callbacks,
          repeats,
          hidden: document.hidden,
          intervals: [],
        };
        void send();
      },
      (e) => {
        if (!active) return;
        if (e.code === 1) {
          clear();
          void finish(id, true);
        } else say("GPS unavailable. Waiting for another reading.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 25000 },
    );
    timer = window.setInterval(send, 1000);
    document.addEventListener("visibilitychange", send);
    window.addEventListener("online", send);
    return clear;
  }, [run]);
  const age = latest
    ? Math.max(0, Math.floor((now - latest.fix) / 1000))
    : null;
  const elapsed = run ? Math.max(0, Math.floor((now - run.started) / 1000)) : 0;
  return (
    <main>
      <header>
        <span className="logo">
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="4" y="3" width="16" height="16" rx="4" />
            <path d="M4 13h16M5 7h14M7 19v3m10-3v3M7 16h2m6 0h2" />
          </svg>
        </span>
        Kolkata Bus Tracker
      </header>
      <div className="stripe" />
      <small>FIELD TEST &nbsp; / &nbsp; 01</small>
      <h1>
        {run
          ? "Ride in progress"
          : report
            ? "Run results"
            : access
              ? "Set up a ride"
              : "Location test"}
      </h1>
      {!access ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void perform(async () => {
              await api("check", { code });
              unlock(true);
            });
          }}
        >
          <p>
            Help measure how often your phone sends updates during a bus ride.
          </p>
          <label>
            Tester invitation
            <input
              required
              type="password"
              autoComplete="off"
              placeholder="Enter private code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button disabled={busy}>Continue →</button>
          <p>
            <a href="/search.html">Try the S-9 bus search without an invitation</a>
          </p>
        </form>
      ) : run ? (
        <section>
          <strong>
            {platform} · {scenario}
          </strong>
          <h2>
            {!online
              ? "Offline"
              : age === null
                ? "Waiting for first receipt"
                : age >= 60
                  ? "Reading stale"
                  : "Sharing · receipt confirmed"}
          </h2>
          <dl>
            {Object.entries({
              Elapsed: elapsed + " s",
              "Confirmed updates": count,
              "Last receipt": latest ? stamp(latest.received) : "—",
              "Reading age": age === null ? "—" : age + " s",
              "GPS accuracy": latest ? "± " + latest.accuracy + " m" : "—",
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <button className="stop" onClick={() => finish(run.id, true)}>
            Stop sharing
          </button>
        </section>
      ) : report ? (
        <Results
          r={report}
          reset={() => {
            show(undefined);
            say("");
          }}
        />
      ) : (
        <section>
          <label>
            Phone and browser
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
            >
              {["Android Chrome", "iPhone Safari"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Test condition
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
            >
              {scenarios.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <p>
            By starting, you agree to share reading times, accuracy, callback
            statistics, page visibility and test settings with the test team for
            seven days. Coordinates stay on your phone. Hosting providers may
            log connection metadata.
          </p>
          <p>
            Stop anytime. Your session expires after 90 seconds of silence or 30
            minutes total. Offline stops take effect locally first.
          </p>
          <button disabled={busy} onClick={start}>
            {busy ? "Please wait…" : "Start sharing"}
          </button>
        </section>
      )}
      {localStop && !busy && (
        <p>
          Stopped on this phone. Server stop unconfirmed. The session expires
          after 90 seconds without receipts.
        </p>
      )}
      <p role="status">{message}</p>
      {access && !run && prior && (
        <>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => finish(prior, false)}
          >
            Check last run
          </button>
          {(!report || report.state === "active") && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => finish(prior, true)}
            >
              End last session
            </button>
          )}
        </>
      )}
      <footer>Private test · No public locations</footer>
    </main>
  );
}
function Results({ r, reset }: { r: Reply; reset: () => void }) {
  const end = Math.min(r.now, r.started + 900000);
  const duration = end - r.started;
  const events = r.events.filter((e) => e.received <= end);
  const { fresh, gap } = metrics(r.started, end, events);
  return (
    <section>
      <strong>Server session · {r.state}</strong>
      <h2>
        {events.length} updates in {Math.round(duration / 1000)} s
      </h2>
      <p>
        {fresh.toFixed(1)}% fresh · {gap.toFixed(1)} s longest gap
      </p>
      <p>
        Includes silence from the start of the run through this check, capped at
        15 minutes.
      </p>
      <details>
        <summary>Server receipts</summary>
        {events.map((e, i) => (
          <p key={i}>
            {stamp(e.received)} · +
            {(
              (e.received - (r.events[i - 1]?.received ?? r.started)) /
              1000
            ).toFixed(1)}{" "}
            s · ±{e.accuracy} m
          </p>
        ))}
      </details>
      <button onClick={reset}>Back to setup</button>
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
