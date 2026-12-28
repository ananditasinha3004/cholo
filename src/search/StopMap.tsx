import { addStops } from "./markers";
import { useBackLayer } from "./navigation";
import type { Props } from "./RouteMap";
import {
  arrivalText,
  offsetNote,
  distanceText,
  reportRemaining,
} from "./arrival";
import { useEffectEvent, useEffect, useMemo, useRef, useState } from "react";
import { stale, useSharing } from "./sharing";
import { labelStops } from "./labels";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { StopSearch } from "./StopSearch";
import { RidePreview } from "./RidePreview";
import { busIcon, steer, drawRoad } from "./vehicle";
import { fillGaps, estimatedReplay, roadReplay, replayPaths } from "./road";
import { patchesFor, estimateFor, pointsFor, pathsFor } from "./local";
import type { Route } from "./search";

// Leave a short hold at each reported stop within the two-second replay.
const travelMs = 1650;
function motionAllowed() {
  return (
    !document.hidden &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function StopMap({
  trip,
  route,
  start,
  end,
  points,
}: Props & { points: [number, number][] }) {
  const picker = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [selected, select] = useState(start);
  type Place = { point: L.LatLng; stop: number | null };
  const [saved, save] = useState<Place | null>(null);
  // Undefined closes the picker. Null is an open picker without a selection.
  const [choice, choose] = useState<Place | null | undefined>(undefined);
  const [mapPicking, setMapPicking] = useState(false);
  const picking = choice !== undefined;
  const place = picking ? choice : saved;
  const waiting = place?.point ?? null;
  const waitingName =
    place?.stop == null ? "Waiting point" : route.stops[place.stop].name;
  const stopPlace = (i: number): Place => ({
    point: L.latLng(points[i]),
    stop: i,
  });
  const [preview, setPreview] = useState<number | null>(null);
  const pickOnMap = useEffectEvent((point: L.LatLng, stop: number | null) => {
    if (preview !== null) return;
    if (picking) {
      setMapPicking(true);
      choose({ point, stop });
      return;
    }
    if (stop !== null) {
      setFollow(false);
      select(stop);
      map.current!.setView(point, Math.max(16, map.current!.getZoom()));
    } else {
      setFollow(true);
      save({ point, stop });
    }
  });
  const [follow, setFollow] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [options, setOptions] = useState(false);
  const [allStops, setAllStops] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);
  const [streetPreference, setStreets] = useState(false);
  const [previewStreets, setPreviewStreets] = useState(true);
  const streets =
    preview !== null
      ? previewStreets
      : streetPreference || (picking && mapPicking);
  const [failed, setFailed] = useState(false);
  const bounds = useMemo(() => L.latLngBounds(points).pad(0.12), [points]);
  useEffect(() => {
    const view = L.map(container.current!, {
      minZoom: 6,
      fadeAnimation: false,
      zoomAnimation: false,
      zoomSnap: 0.25,
      maxZoom: 19,
      scrollWheelZoom: false,
    }).fitBounds(bounds);
    map.current = view;
    L.control.scale({ imperial: false }).addTo(view);
    addStops(view, points, route, start, end, pickOnMap);
    view.on("click", (e) => pickOnMap(e.latlng, null));
    const resize = new ResizeObserver(() => view.invalidateSize());
    resize.observe(container.current!);
    return () => {
      resize.disconnect();
      view.remove();
      map.current = null;
    };
  }, [points, route, bounds, start, end]);
  useEffect(() => {
    if (!streets) return;
    const layer = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        referrerPolicy: "origin",
        maxZoom: 19,
      },
    )
      .on("tileerror", () => setFailed(true))
      .addTo(map.current!);
    return () => {
      layer.remove();
    };
  }, [streets]);
  useEffect(() => {
    if (!waiting) return;
    const pin = L.marker(waiting, {
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000,
      icon: L.divIcon({ className: "waitDot", iconSize: [18, 18] }),
    }).addTo(map.current!);
    return () => {
      pin.remove();
    };
  }, [waiting]);
  const { reports, now, ride, stopSharing, reminder, setSpeed } = useSharing();
  const road = useMemo(() => {
    const legs = estimateFor(route);
    if (legs) {
      const full = estimatedReplay(points, legs);
      if (full) return full;
    }
    const draft = replayPaths(points, pathsFor(route));
    const patches = patchesFor(route);
    return patches ? (fillGaps(draft, patches) ?? draft) : draft;
  }, [route, points]);
  const estimate = road.some((s) => s.incoming?.estimated);
  const mixed =
    estimate && road.some((s) => s.incoming && !s.incoming.estimated);
  const offsets = useMemo(
    () =>
      estimate
        ? road.map((r, i) => L.latLng(r.point).distanceTo(points[i]))
        : undefined,
    [estimate, points, road],
  );
  const hasRoad = road.some((r) => r.incoming);
  const buses = reports.filter((r) => r.route === route.id);
  const showing = preview !== null && !buses.length;
  const active = showing || !!buses.length;
  const quiet = streets && !failed && !allStops && !picking;
  useBackLayer(expanded, () => setExpanded(false));
  useBackLayer(options, () => setOptions(false));
  useBackLayer(picking || showing, () => {
    choose(undefined);
    setPreview(null);
    setFailed(false);
    map.current?.fitBounds(bounds, { animate: false });
  });
  useEffect(() => {
    if (buses.length) {
      setPreview(null);
      choose(undefined);
    }
  }, [buses.length]);
  useEffect(() => {
    if (!hasRoad) return;
    const view = map.current!;
    const attribution =
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
    if (estimate) view.attributionControl.addAttribution(attribution);
    const layer = drawRoad(view, road, trip ? [start, end] : undefined);
    return () => {
      if (estimate) view.attributionControl.removeAttribution(attribution);
      layer.remove();
    };
  }, [trip, hasRoad, road, start, end, estimate]);
  const busKey = buses.map((b) => b.index).join(",");
  const indices = useMemo(
    () => (busKey ? busKey.split(",").map(Number) : []),
    [busKey],
  );
  const fastStep = buses.some((b) => b.fastStep === true);
  const previousFrame = useRef<{ waiting: L.LatLng; indices: number[] } | null>(
    null,
  );
  // Reframe only on a changed report, waiting point or viewport, never on age ticks.
  useEffect(() => {
    const view = map.current!;
    const previous = previousFrame.current;
    previousFrame.current = null;
    if (!follow || !indices.length) return;
    if (!waiting) {
      const pause = () => setFollow(false);
      const targets = indices.flatMap((i) =>
        fastStep && road[i].incoming ? road[i].incoming.path : [road[i].point],
      );
      view.fitBounds(L.latLngBounds(targets), {
        padding: [50, 60],
        maxZoom: 16,
        animate: false,
      });
      view.on("dragstart zoomstart", pause);
      return () => {
        view.off("dragstart zoomstart", pause);
      };
    }
    previousFrame.current = { waiting, indices };
    const glide =
      fastStep &&
      motionAllowed() &&
      previous?.waiting === waiting &&
      previous.indices !== indices;
    const targets = L.latLngBounds([
      waiting,
      ...indices.map((i) => road[i].point),
    ]);
    const pause = () => setFollow(false);
    const fit: L.FitBoundsOptions = { padding: [70, 86], maxZoom: 17 };
    function frame() {
      view.off("movestart zoomstart", pause);
      view.fitBounds(targets, { ...fit, animate: false });
      view.on("movestart zoomstart", pause);
    }
    view.invalidateSize({ animate: false });
    if (glide) {
      view.flyToBounds(targets, { ...fit, duration: travelMs / 1000 });
      view.on("movestart zoomstart", pause);
    } else frame();
    view.on("resize", frame);
    return () => {
      view.off("resize", frame);
      view.off("movestart zoomstart", pause);
      if (glide && map.current === view) view.stop();
    };
  }, [follow, waiting, indices, road, start, end, fastStep]);
  useEffect(() => {
    const view = map.current!;
    return labelStops(
      view,
      route,
      points,
      indices,
      waiting,
      waitingName,
      selected,
      quiet,
      trip ? [start, end] : undefined,
    );
  }, [
    route,
    points,
    indices,
    waiting,
    waitingName,
    selected,
    start,
    end,
    trip,
    quiet,
  ]);
  useEffect(() => {
    if (!expanded) return;
    const panel = expandButton.current!.closest<HTMLElement>(".mapPanel")!;
    const blocked: HTMLElement[] = [];
    for (
      let node: HTMLElement | null = panel;
      node && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement?.children ?? []) {
        if (
          sibling !== node &&
          sibling instanceof HTMLElement &&
          !sibling.inert
        ) {
          sibling.inert = true;
          blocked.push(sibling);
        }
      }
    }
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const nodes = [
        ...panel.querySelectorAll<HTMLElement>(
          'button:enabled,input:enabled,select:enabled,a[href],[tabindex="0"]',
        ),
      ].filter((x) => x.getClientRects().length && !x.closest("[inert]"));
      const first = nodes[0],
        last = nodes.at(-1);
      if (
        !panel.contains(document.activeElement) ||
        document.activeElement === (e.shiftKey ? first : last)
      ) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    expandButton.current?.focus({ preventScroll: true });
    document.addEventListener("keydown", trap);
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    map.current?.invalidateSize({ animate: false });
    return () => {
      document.removeEventListener("keydown", trap);
      blocked.forEach((node) => (node.inert = false));
      document.body.style.overflow = original;
      expandButton.current?.focus({ preventScroll: true });
    };
  }, [expanded]);
  useEffect(() => {
    if (!expanded && !picking) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (picking) choose(undefined);
        else if (options) setOptions(false);
        else setExpanded(false);
      }
    };
    document.addEventListener("keydown", close);

    return () => document.removeEventListener("keydown", close);
  }, [expanded, options, picking]);
  useEffect(() => {
    if (reminder) {
      setOptions(false);
      setExpanded(false);
    }
  }, [reminder]);
  const group = useMemo(() => L.layerGroup(), []);
  useEffect(() => {
    group.addTo(map.current!);
    return () => {
      group.remove();
    };
  }, [group, points, route, start, end]);
  // Measure the remaining map area after the picker changes the full-screen layout.
  useEffect(() => {
    if (!picking || mapPicking) return;
    map.current
      ?.invalidateSize({ animate: false })
      .fitBounds(
        saved ? L.latLngBounds([...points, saved.point]).pad(0.12) : bounds,
        { animate: false },
      );
  }, [picking, mapPicking, saved, points, bounds]);
  function beginPreview(target: Place | null) {
    save(target);
    if (target && target.stop !== null) select(target.stop);
    choose(undefined);
    if (!streets) setFailed(false);
    setPreviewStreets(true);
    setPreview(target ? (target.stop ?? nearest!.index) : 0);
    if (!expanded)
      requestAnimationFrame(() =>
        container.current?.scrollIntoView({ block: "center" }),
      );
  }
  const nearest = useMemo(() => {
    if (!place || place.stop !== null) return null;
    const distances = points.map((point) => place.point.distanceTo(point));
    const distance = Math.min(...distances);
    const index = distances.indexOf(distance);
    return {
      index,
      distance,
      label:
        route.stops[index].name +
        " · " +
        distanceText(distance) +
        " straight-line distance",
    };
  }, [place, points, route]);
  const boarding = place?.stop ?? nearest?.index;
  return (
    <div
      className={
        "mapPanel" +
        (expanded ? " expandedMap" : "") +
        (streets ? " streetMap" : "") +
        (quiet ? " quietMap" : "")
      }
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? route.number + " route map" : undefined}
      aria-live="off"
    >
      <div className="mapBar">
        <strong>
          {route.number} → {route.stops.at(-1)!.name}
          <span className="draftNote">
            {trip
              ? route.stops[start].name + " → " + route.stops[end].name
              : "Awaiting verification"}
            {mixed
              ? " · Includes estimated roads"
              : estimate
                ? " · Estimated roads"
                : active && hasRoad
                  ? " · Draft path"
                  : ""}
          </span>
        </strong>
        <button
          aria-label={expanded ? "Exit full screen" : undefined}
          ref={expandButton}
          aria-expanded={expanded}
          onClick={() => {
            setOptions(false);
            setExpanded(!expanded);
          }}
        >
          {expanded ? (
            <>
              <span aria-hidden="true">↙</span>
              <span className="exitText"> Exit full screen</span>
            </>
          ) : (
            "↗ Full screen"
          )}
        </button>
        {expanded && ride && (
          <button className="endRide" onClick={stopSharing}>
            Stop sharing {ride.route.number}
          </button>
        )}
      </div>
      {!active && picking && (
        <div className="waitingPicker" ref={picker}>
          <strong>
            {mapPicking
              ? "Tap the map where you are"
              : "Where are you waiting?"}
          </strong>
          {!mapPicking && (
            <>
              <StopSearch
                route={route}
                onPick={(i) => {
                  const next = stopPlace(i);
                  choose(next);
                  map.current?.setView(next.point, 16, { animate: false });
                }}
              />
              <button
                className="pickMethod"
                onClick={() => {
                  setMapPicking(true);
                  choose(null);
                  if (!streets) setFailed(false);
                  if (!expanded)
                    requestAnimationFrame(() =>
                      picker.current?.scrollIntoView({ block: "start" }),
                    );
                }}
              >
                Select on map
              </button>
              <button className="trackOnly" onClick={() => beginPreview(null)}>
                Just track the bus
              </button>
              <div>
                No GPS or location sharing. Streets load from OpenStreetMap.
              </div>
            </>
          )}
          <div aria-live="polite">
            {choice ? (
              <>
                {nearest ? (
                  <>
                    Nearest listed stop · {nearest.label}. ETA is for this stop.
                    {nearest.distance > 500 && (
                      <p role="alert">
                        Your pin is over 500 m from a stop on this route. Move
                        it closer or preview arrival at{" "}
                        {route.stops[nearest.index].name}.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {waitingName} ·{" "}
                    {choice.stop === 0
                      ? "The bus starts here."
                      : "Bus approaches from " +
                        route.stops[Math.max(0, choice.stop! - 3)].name +
                        "."}
                  </>
                )}
              </>
            ) : (
              mapPicking && "Zoom in, then tap to drop or move your pin."
            )}
          </div>
          <div className="pickerActions">
            <button
              onClick={() => {
                if (mapPicking) {
                  setMapPicking(false);
                  choose(saved);
                } else choose(undefined);
              }}
            >
              {mapPicking ? "Back" : "Cancel"}
            </button>
            {(choice || mapPicking) && (
              <button
                disabled={!choice}
                onClick={() => choice && beginPreview(choice)}
              >
                Start preview
              </button>
            )}
          </div>
        </div>
      )}
      {!active && !picking && (
        <div className="previewStart">
          <button
            onClick={() => {
              setOptions(false);
              setMapPicking(false);
              choose(saved);
              if (!expanded)
                requestAnimationFrame(() =>
                  picker.current?.scrollIntoView({ block: "nearest" }),
                );
            }}
          >
            ▶ Preview ride
          </button>
          {trip && (
            <button
              className="plannedStart"
              onClick={() => beginPreview(stopPlace(start))}
            >
              Preview from {route.stops[start].name}
            </button>
          )}
          <small>
            {mixed
              ? "Simulated bus · Some sections estimated"
              : estimate
                ? "Simulated bus on estimated roads"
                : hasRoad
                  ? "Simulated bus"
                  : "Stops only · Road path unavailable"}{" "}
            · Loads streets from OpenStreetMap
          </small>
        </div>
      )}
      {showing && map.current && (
        <RidePreview
          view={map.current}
          road={road}
          route={route}
          offsets={offsets}
          start={Math.max(0, preview - 3)}
          arrival={preview}
          waiting={waiting}
          waitingName={waitingName}
          exit={trip ? end : undefined}
          stop={() => {
            setPreview(null);
            setFailed(false);
            map.current?.fitBounds(bounds, { animate: false });
          }}
        />
      )}
      <div
        className="stopMap"
        ref={container}
        role="region"
        aria-label={route.number + " stop map"}
      />
      {streets && failed && (
        <p role="status">
          Some street tiles couldn't load. Stop markers are visible.
        </p>
      )}
      <div className="mapDock">
        <div className="mapReports">
          {" "}
          {!buses.length && <strong>Simulation only · No shared bus</strong>}
          {buses.map((r) => (
            <div
              key={r.id}
              className={"report" + (stale(r, now) ? " stale" : "")}
            >
              <BusMarker
                group={group}
                route={route}
                road={road}
                index={r.index}
                fastStep={r.fastStep === true}
                old={stale(r, now)}
              />
              <strong>
                Simulated
                {ride?.report.id === r.id && ride.speed === 10 ? " · 10×" : ""}
                <span className="inlineDirection">
                  {" "}
                  · {route.number} → {route.stops.at(-1)!.name}
                </span>
              </strong>
              <div>
                {stale(r, now) ? "Stale" : "Fresh"} · Updated{" "}
                {Math.max(0, Math.floor((now - r.updated) / 1000))}s ago
              </div>
              {waiting && boarding !== undefined && (
                <div className="reportArrival">
                  {stale(r, now) ? (
                    "ETA unavailable"
                  ) : (
                    <>
                      <span className="arrival">
                        {distanceText(waiting.distanceTo(road[r.index].point))}{" "}
                        {nearest ? "from pin" : "away"} ·{" "}
                        {arrivalText(
                          ride?.report.id === r.id && ride.paused
                            ? null
                            : reportRemaining(
                                r.index,
                                boarding,
                                now - r.updated,
                                r.speed === 10 ? 10 : 1,
                              ),
                          offsets?.[boarding],
                        )}
                      </span>
                      <span>
                        {nearest ? "ETA at nearest stop" : "Stop"} ·{" "}
                        {route.stops[boarding].name}
                      </span>
                      {offsetNote(offsets?.[boarding]) && (
                        <span>{offsetNote(offsets?.[boarding])}</span>
                      )}
                    </>
                  )}
                </div>
              )}
              <p>
                {offsets && offsets[r.index] > 100
                  ? Math.round(offsets[r.index]) + " m from listed stop · "
                  : "Approx. location near "}
                {route.stops[r.index].name}
              </p>
            </div>
          ))}
        </div>
        {!!buses.length && (
          <button
            className="locate"
            onClick={() => {
              setOptions(false);
              if (waiting) setFollow(!follow);
              else {
                setFollow(true);
                map.current?.fitBounds(
                  L.latLngBounds(indices.map((i) => road[i].point)),
                  { padding: [62, 80], maxZoom: 16, animate: false },
                );
              }
            }}
          >
            {waiting
              ? follow
                ? "Pause auto-zoom"
                : "Resume auto-zoom"
              : "Show bus"}
          </button>
        )}
        {picking && !mapPicking && (
          <button
            aria-pressed={streets}
            onClick={() => {
              setFailed(false);
              setStreets(!streets);
            }}
          >
            {streets ? "Hide streets" : "Load streets"}
          </button>
        )}
        {expanded && !picking && (
          <button aria-expanded={options} onClick={() => setOptions(!options)}>
            {options ? "Close" : "Options"}
          </button>
        )}
      </div>
      <div className="mapTools" hidden={picking || (expanded && !options)}>
        {ride?.route === route && (
          <div className="demoSpeed">
            <strong>
              Simulation · {ride.speed === 10 ? "2" : "20"} seconds per stop
            </strong>
            <div className="mapActions">
              <button
                onClick={() => {
                  setSpeed(ride.speed === 1 ? 10 : 1);
                  setOptions(false);
                }}
              >
                {ride.speed === 1 ? "Use 10× speed" : "Normal speed"}
              </button>
              <button
                onClick={() => {
                  setSpeed(10, true);
                  setFollow(true);
                  setOptions(false);
                }}
              >
                Replay at 10×
              </button>
            </div>
          </div>
        )}
        <div className="mapActions">
          <button
            onClick={() => {
              setOptions(false);
              setFollow(false);
              map.current?.fitBounds(
                waiting
                  ? L.latLngBounds([...points, waiting]).pad(0.12)
                  : bounds,
              );
            }}
          >
            Fit route
          </button>
          <button
            aria-pressed={streets}
            onClick={() => {
              setFailed(false);
              if (showing) setPreviewStreets(!streets);
              else setStreets(!streets);
              setOptions(false);
            }}
          >
            {streets ? "Hide streets" : "Load streets"}
          </button>
        </div>
        {streets && !failed && (
          <button
            onClick={() => {
              setAllStops(!allStops);
              setOptions(false);
            }}
          >
            {allStops ? "Hide stop markers" : "Show stop markers"}
          </button>
        )}
        <p>
          Loading streets requests the visible area from OpenStreetMap. Stop
          data stays local.
        </p>
        {streets && (
          <button
            onClick={() => {
              setFollow(false);
              map.current?.setView(waiting ?? points[selected], 17);
              setOptions(false);
              if (!expanded)
                container.current?.scrollIntoView({ block: "center" });
            }}
          >
            Zoom to streets near{" "}
            {waiting ? waitingName : route.stops[selected].name}
          </button>
        )}
        {!showing && (
          <>
            {" "}
            {!!buses.length && (
              <StopSearch
                route={route}
                onPick={(i) => {
                  select(i);
                  save(stopPlace(i));
                  setFollow(true);
                  setOptions(false);
                }}
              />
            )}
            <label>
              Explore a stop
              <select
                value={selected}
                onChange={(e) => {
                  const i = Number(e.target.value);
                  setFollow(false);
                  select(i);
                  map.current?.setView(points[i], 17);
                }}
              >
                {route.stops.map((stop, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {stop.name}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Tap the map to set a waiting point or use the selected stop. Only
              visible here.
            </p>
            <button
              onClick={() => {
                setOptions(false);
                save(stopPlace(selected));
                setFollow(true);
                if (!buses.length) map.current?.setView(points[selected], 17);
              }}
            >
              Wait at selected stop
            </button>
            {waiting && (
              <div className="waiting" role="status">
                {waitingName} · {waiting.lat.toFixed(5)},{" "}
                {waiting.lng.toFixed(5)}
                {nearest && <div>Nearest listed stop · {nearest.label}</div>}
                <button onClick={() => save(null)}>Clear point</button>
              </div>
            )}
          </>
        )}
        <p>
          {offsets && Math.max(...offsets) > 100 && (
            <>
              Some listed stops are up to {Math.round(Math.max(...offsets))} m
              from the estimated path.{" "}
            </>
          )}
          {estimate
            ? "Estimated sections follow OpenStreetMap roads between listed stops. The actual bus may take different roads."
            : "10× replay uses draft road geometry where available."}{" "}
          Road path unverified. Zoom in for stop numbers when stop markers are
          on.
        </p>
      </div>
    </div>
  );
}

function BusMarker({
  group,
  route,
  road,
  index,
  fastStep,
  old,
}: {
  group: L.LayerGroup;
  route: Route;
  road: ReturnType<typeof roadReplay>;
  index: number;
  fastStep: boolean;
  old: boolean;
}) {
  const pin = useRef<L.Marker | null>(null);
  const position = useRef(index);
  useEffect(() => {
    const title =
      "Simulated " +
      route.number +
      " → " +
      route.stops.at(-1)!.name +
      (old ? " · Stale" : " · Fresh");
    const marker = L.marker(road[position.current].point, {
      title,
      interactive: false,
      keyboard: false,
      zIndexOffset: 1500,
      icon: busIcon(old),
    }).addTo(group);
    pin.current = marker;
    return () => {
      pin.current = null;
      group.removeLayer(marker);
    };
  }, [group, route, road, old]);
  useEffect(() => {
    const marker = pin.current!;
    const { point, incoming } = road[index];
    const adjacent = position.current + 1 === index;
    position.current = index;
    if (!adjacent || !incoming || !fastStep || old || !motionAllowed()) {
      marker.setLatLng(point);
      const leg = incoming ?? road[index + 1]?.incoming;
      if (leg) steer(marker, leg, incoming ? 1 : 0);
      return;
    }
    // Interpolate between received samples only, never ahead of the report.
    const start = Date.now();
    let frame: number;
    function move() {
      const t = Math.min(1, Math.max(0, (Date.now() - start) / travelMs));
      const progress = 1 - Math.pow(1 - t, 1.5);
      marker.setLatLng(incoming!(progress));
      steer(marker, incoming!, progress);
      if (t < 1) frame = requestAnimationFrame(move);
    }
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [road, index, fastStep, old, group, route]);
  return null;
}
