import {
  arrivalText,
  offsetNote,
  distanceText,
  dwellMs,
  previewRemaining,
  travelTime,
} from "./arrival";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { busIcon, steer, type Road } from "./vehicle";
import type { Route } from "./search";

export function RidePreview({
  view,
  road,
  route,
  offsets,
  start,
  arrival,
  waiting,
  waitingName,
  exit,
  stop,
}: {
  view: L.Map;
  road: Road;
  route: Route;
  offsets?: number[];
  start: number;
  arrival: number;
  waiting: L.LatLng | null;
  waitingName: string;
  exit?: number;
  stop: () => void;
}) {
  // Keep movement in view even when regional stops are many kilometres apart.
  const zoomFor = (index: number) => {
    const metres = road[index]?.incoming?.total ?? 0;
    return 17 - Math.max(0, Math.ceil(Math.log2(Math.max(1, metres / 1500))));
  };
  const readout = (index: number, elapsed: number, position: L.LatLng) =>
    waiting
      ? distanceText(waiting.distanceTo(position)) +
        (waitingName === "Waiting point" ? " from pin · " : " away · ") +
        arrivalText(
          previewRemaining(road, index, elapsed, arrival),
          offsets?.[arrival],
        )
      : "";
  const [estimate, setEstimate] = useState(() =>
    readout(start + 1, 0, L.latLng(road[start].point)),
  );
  const [next, setNext] = useState(start + 1);
  const [following, follow] = useState(true);
  const tracking = useRef(true);
  const recenter = useRef(() => {});
  useEffect(() => {
    const marker = L.marker(road[start].point, {
      icon: busIcon(),
      interactive: false,
      keyboard: false,
      zIndexOffset: 3000,
      title: "Simulated ride",
    }).addTo(view);

    const pause = () => {
      tracking.current = false;
      follow(false);
    };
    view.on("dragstart zoomstart", pause);
    let lastEstimate = 0;
    let frame: number,
      panAfter = 0;
    let index = start + 1,
      elapsed = waiting && arrival === 0 ? -dwellMs : 0,
      last = performance.now();
    function frameApproach() {
      if (!tracking.current) return;
      view.off("zoomstart", pause);
      if (waiting && index <= arrival) {
        const path = road[index].incoming?.path ?? [
          road[index - 1].point,
          road[index].point,
        ];
        const size = view.getSize();
        view.fitBounds(L.latLngBounds([...path, waiting]), {
          maxZoom: 17,
          padding: [Math.min(56, size.x * 0.2), Math.min(70, size.y * 0.2)],
          animate: false,
        });
      } else
        view.setView(marker.getLatLng(), zoomFor(index), { animate: false });
      view.on("zoomstart", pause);
      panAfter = 0;
    }
    recenter.current = frameApproach;
    frameApproach();
    view.on("resize", frameApproach);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function animate(time: number) {
      elapsed += Math.max(0, Math.min(time - last, 100));
      last = time;
      const leg = road[index].incoming;
      const duration = travelTime(road[index]);
      const t = Math.max(0, Math.min(1, elapsed / duration));
      if (leg) {
        const p = reduced.matches && t < 1 ? 0 : t;
        marker.setLatLng(leg(p));
        steer(marker, leg, p);
      } else if (t === 1) marker.setLatLng(road[index].point);
      if (waiting && time - lastEstimate >= 250) {
        setEstimate(readout(index, elapsed, marker.getLatLng()));
        lastEstimate = time;
      }
      if (tracking.current && index > arrival && time >= panAfter) {
        const at = marker.getLatLng();
        const offset = view
          .latLngToContainerPoint(at)
          .subtract(view.getSize().divideBy(2));
        const size = view.getSize();
        if (
          Math.abs(offset.x) > size.x * 0.22 ||
          Math.abs(offset.y) > size.y * 0.22
        ) {
          panAfter = time + 950;
          view.panTo(at, {
            animate: !!leg && !reduced.matches && view.getBounds().contains(at),
            duration: 0.9,
          });
        }
      }
      if (elapsed >= duration + dwellMs) {
        elapsed = 0;
        index++;
        setNext(index);
        if (index === road.length) return;
        if (index <= arrival + 1 || view.getZoom() !== zoomFor(index))
          frameApproach();
      }
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      view.off("dragstart zoomstart", pause);
      view.off("resize", frameApproach);
      marker.remove();
    };
  }, [view, road, start, arrival, waiting]);
  const target = Math.min(next, road.length - 1);
  const gap = offsets?.[target] ?? 0;
  return (
    <div className="ridePreview">
      <div>
        <strong>
          Simulated ride ·{" "}
          {road[target].incoming?.estimated
            ? "Estimated roads"
            : road.some((r) => r.incoming)
              ? "Draft route"
              : "Stops only"}
        </strong>
        {waiting && (
          <>
            <div className="arrival">{estimate}</div>
            <div>
              {waitingName === "Waiting point"
                ? "Nearest stop · " + route.stops[arrival].name + " (ETA here)"
                : "Waiting at " + waitingName}
            </div>
            <div className="distanceNote">
              Straight-line distance · Simulated time
              {offsetNote(offsets?.[arrival]) && (
                <div>{offsetNote(offsets?.[arrival])}</div>
              )}
            </div>
          </>
        )}
        {exit !== undefined && (
          <div className="exitStop">Get off at {route.stops[exit].name}</div>
        )}
        <div>
          {next === road.length
            ? offsetNote(gap)
              ? "End of route"
              : "Arrived"
            : road[next].incoming
              ? "Next stop"
              : "Path unavailable · Skipping to"}{" "}
          · {route.stops[target].name}
          {gap > 100 && (!waiting || target !== arrival) && (
            <div>Road point is {Math.round(gap)} m from the listed stop</div>
          )}
        </div>
      </div>
      {!following && (
        <button
          onClick={() => {
            tracking.current = true;
            recenter.current();
            follow(true);
          }}
        >
          Follow bus
        </button>
      )}
      <button onClick={stop}>End preview</button>
    </div>
  );
}
