import { reportInterval as normalInterval } from "./arrival";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { routeById } from "./local";
import type { Route } from "./search";

const lifetime = 30 * 60_000,
  warning = 5 * 60_000;
type Report = {
  id: string;
  route: string;
  index: number;
  speed?: 1 | 10;
  fastStep?: boolean;
  updated: number;
  expires: number;
};
type Ride = { route: Route; report: Report; paused: boolean; speed: 1 | 10 };
type Message =
  | { type: "request" }
  | { type: "stop"; id: string }
  | { type: "report"; report: Report };
type Sharing = {
  now: number;
  reports: Report[];
  ride: Ride | null;
  start: (route: Route) => void;
  stopSharing: () => void;
  setSpeed: (speed: 1 | 10, replay?: boolean) => void;
  reminder: boolean;
};
const Context = createContext<Sharing | null>(null);
export function useSharing() {
  return useContext(Context)!;
}
export function stale(report: Report, now: number) {
  return now - report.updated > 40_000;
}
function visible(report: Report, now: number) {
  return now < report.expires && now - report.updated < 90_000;
}
function direction(route: Route) {
  return (
    route.number +
    " · " +
    route.stops[0].name +
    " → " +
    route.stops.at(-1)!.name
  );
}

export function SharingPreview({ children }: { children: ReactNode }) {
  const current = useRef<Ride | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const [now, setNow] = useState(Date.now);
  const [ride, setRide] = useState<Ride | null>(null);
  const [others, setOthers] = useState<Report[]>([]);
  const [notice, setNotice] = useState("");
  function send(message: Message) {
    channel.current?.postMessage(message);
  }
  function update(next: Ride | null) {
    current.current = next;
    setRide(next);
    setNow(Date.now());
  }
  function stop(message: string) {
    if (current.current) send({ type: "stop", id: current.current.report.id });
    update(null);
    setNotice(message);
  }
  function start(route: Route) {
    if (current.current || document.hidden) return;
    const time = Date.now();
    const report = {
      id: crypto.randomUUID(),
      route: route.id!,
      index: Math.floor(route.stops.length / 3),
      updated: time,
      expires: time + lifetime,
    };
    setNotice("");
    update({ route, report, paused: false, speed: 1 });
    send({ type: "report", report });
  }
  function setSpeed(speed: 1 | 10, replay = false) {
    const active = current.current;
    if (!active || document.hidden) return;
    const time = Date.now();
    if (time >= active.report.expires)
      return stop("Simulated sharing expired.");
    if (!replay) {
      const report = { ...active.report, speed };
      update({ ...active, speed, report });
      send({ type: "report", report });
      tick();
      return;
    }
    const report = {
      ...active.report,
      speed,
      fastStep: false,
      index: Math.floor(active.route.stops.length / 3),
      updated: time,
    };
    update({ ...active, speed, report, paused: false });
    send({ type: "report", report });
  }
  function tick() {
    const time = Date.now();
    setNow(time);
    setOthers((previous) =>
      previous.some((r) => !visible(r, time))
        ? previous.filter((r) => visible(r, time))
        : previous,
    );
    const active = current.current;
    if (!active) return;
    const { report, route, paused } = active;
    if (time >= report.expires) return stop("Simulated sharing expired.");
    if (
      document.hidden ||
      paused ||
      time - report.updated < normalInterval / active.speed
    )
      return;
    // Only the rendered transition is animated. Reports remain discrete stops.
    const next = {
      ...report,
      fastStep: active.speed === 10 && time - report.updated < 3000,
      updated: time,
      index: Math.min(report.index + 1, route.stops.length - 1),
    };
    update({ ...active, report: next });
    send({ type: "report", report: next });
  }
  useEffect(() => {
    // Same-origin windows exchange only temporary IDs, times and stop indices.
    if ("BroadcastChannel" in window) {
      const bus = new BroadcastChannel("cholo-preview-v1");
      channel.current = bus;
      bus.onmessage = ({ data }: MessageEvent<Message>) => {
        const time = Date.now();
        const own = current.current?.report;
        if (data?.type === "request") {
          if (own && visible(own, time)) send({ type: "report", report: own });
        } else if (data?.type === "stop") {
          setOthers((prev) => prev.filter((r) => r.id !== data.id));
        } else if (data?.type === "report") {
          const r = data.report;
          if (
            !r ||
            typeof r.id !== "string" ||
            !Number.isInteger(r.index) ||
            r.index < 0 ||
            !Number.isFinite(r.updated) ||
            r.updated > time ||
            !Number.isFinite(r.expires) ||
            !visible(r, time) ||
            typeof r.route !== "string" ||
            r.index >= (routeById.get(r.route)?.stops.length ?? 0)
          )
            return;
          setNow(time);
          setOthers((prev) => [...prev.filter((old) => old.id !== r.id), r]);
        }
      };
      send({ type: "request" });
    }

    const leave = () => {
      if (current.current) stop("Simulated sharing stopped.");
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", tick);
      channel.current?.close();
      channel.current = null;
    };
  }, []);
  const running = !!ride || others.length > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [running]);
  // Schedule against the report time so the one-second UI clock cannot delay a fast step.
  useEffect(() => {
    if (!ride || ride.paused) return;
    const delay =
      ride.report.updated + normalInterval / ride.speed - Date.now();
    const timer = setTimeout(tick, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [ride]);
  const remaining = ride ? ride.report.expires - now : 0;
  const stopSharing = () => stop("Simulated sharing stopped.");
  const reports =
    ride && visible(ride.report, now) ? [ride.report, ...others] : others;
  return (
    <Context.Provider
      value={{
        ride,
        start,
        reports,
        now,
        stopSharing,
        setSpeed,
        reminder: !!ride && remaining <= warning,
      }}
    >
      {ride ? (
        <aside className="sharing">
          <strong role="status">
            {ride.paused || document.hidden
              ? "Updates paused"
              : "Sharing active"}{" "}
            · Simulation
          </strong>
          <div>{direction(ride.route)}</div>
          <p>
            {Math.ceil(remaining / 60000)} min left · Keep this window visible
          </p>
          {remaining <= warning && (
            <strong role="alert">Are you still on the bus?</strong>
          )}
          <div className="shareActions">
            {remaining <= warning ? (
              <button
                onClick={() => {
                  const time = Date.now();
                  if (time >= ride.report.expires) return tick();
                  const report = { ...ride.report, expires: time + lifetime };
                  update({ ...ride, report });
                  if (visible(report, time)) send({ type: "report", report });
                }}
              >
                Extend 30 min
              </button>
            ) : null}
            <button
              onClick={() => {
                update({ ...ride, paused: !ride.paused });
                tick();
              }}
            >
              {ride.paused ? "Resume updates" : "Pause updates"}
            </button>
            <button className="stopSharing" onClick={stopSharing}>
              Stop sharing
            </button>
          </div>
        </aside>
      ) : (
        notice && (
          <div className="shareNotice" role="status">
            {notice}
            <button aria-label="Dismiss" onClick={() => setNotice("")}>
              ×
            </button>
          </div>
        )
      )}
      {children}
    </Context.Provider>
  );
}

export function Board({
  route,
  onStart,
}: {
  route: Route;
  onStart: () => void;
}) {
  const { ride, start } = useSharing();
  const [step, setStep] = useState<
    "closed" | "confirm" | "permission" | "denied"
  >("closed");
  if (ride)
    return ride.route === route ? (
      <p>Sharing this direction · Simulation</p>
    ) : (
      <p>Stop sharing before switching buses.</p>
    );
  if (step === "closed" || step === "denied")
    return (
      <>
        <button className="board" onClick={() => setStep("confirm")}>
          I'm on this bus
        </button>
        <p>
          {step === "denied"
            ? "Permission declined. Nothing shared."
            : "Simulation only · No GPS required"}
        </p>
      </>
    );
  return (
    <div className="consent">
      <strong>
        {step === "confirm"
          ? "Confirm your bus and direction"
          : "Allow simulated location?"}
      </strong>
      <div>{direction(route)}</div>
      {step === "confirm" ? (
        <>
          <p>
            Other Cholo preview windows in this browser can see a simulated bus
            every 20 seconds by default, or every 2 seconds at 10× speed. Your
            identity stays hidden. No device location or journey history is
            collected.
          </p>
          <p>
            Keep this window visible. Stop anytime. Sharing ends after 30
            minutes unless extended.
          </p>
          <button className="board" onClick={() => setStep("permission")}>
            Confirm bus and direction
          </button>
          <button onClick={() => setStep("closed")}>Cancel</button>
        </>
      ) : (
        <>
          <p>
            This test uses sample stops. Your phone’s location permission stays
            unchanged.
          </p>
          <button
            className="board"
            onClick={() => {
              start(route);
              setStep("closed");
              onStart();
            }}
          >
            Allow simulation and start sharing
          </button>
          <button onClick={() => setStep("denied")}>Don't allow</button>
        </>
      )}
    </div>
  );
}
