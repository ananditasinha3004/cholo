import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useBackLayer } from "./navigation";
import { Board } from "./sharing";
import { loadRoads, pointsFor } from "./local";
import type { Route } from "./search";

class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">
        The map couldn’t load. You can still read the stop list.{" "}
        <a href={location.href}>Reload page</a>
      </p>
    ) : (
      this.props.children
    );
  }
}
export type Props = { trip: boolean; route: Route; start: number; end: number };
export function RouteMap(props: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useBackLayer(open, () => setOpen(false));
  const [module, setModule] = useState<typeof import("./StopMap")>();
  const StopMap = module?.default;
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState<Route>();
  const [failed, setFailed] = useState<Route>();
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadError(false);
    import("./StopMap").then(
      (chunk) => {
        if (active) setModule(chunk);
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    loadRoads(props.route).then(
      () => {
        if (active) setLoaded(props.route);
      },
      () => {
        if (active) setFailed(props.route);
      },
    );
    return () => {
      active = false;
    };
  }, [open, props.route]);
  const points = useMemo(() => pointsFor(props.route), [props.route]);
  if (!points)
    return <p>Stop coordinates unavailable. Use the stop list below.</p>;
  return (
    <>
      <button
        className="mapToggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Close map" : "View stop map"}
      </button>
      <Board
        route={props.route}
        onStart={() => {
          setOpen(true);
          requestAnimationFrame(() =>
            panel.current?.scrollIntoView({ block: "start" }),
          );
        }}
      />
      {open && (
        <div className="passengerView" ref={panel}>
          {failed === props.route && loaded !== props.route && (
            <p>Roads unavailable. Showing stop locations only.</p>
          )}
          {loadError ? (
            <p role="alert">
              Map controls unavailable. Close and reopen the map to retry.
            </p>
          ) : StopMap && (loaded === props.route || failed === props.route) ? (
            <MapBoundary>
              <StopMap
                key={loaded === props.route ? "roads" : "stops"}
                {...props}
                points={points}
              />
            </MapBoundary>
          ) : (
            <p role="status">Loading route map…</p>
          )}
        </div>
      )}
    </>
  );
}
