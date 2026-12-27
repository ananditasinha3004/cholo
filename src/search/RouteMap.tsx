import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { pointsFor } from "./local";
import type { Route } from "./search";

type Props = { route: Route; start: number; end: number };
export function RouteMap(props: Props) {
  const [open, setOpen] = useState(false);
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
      {open && <StopMap {...props} points={points} />}
    </>
  );
}

function StopMap({
  route,
  start,
  end,
  points,
}: Props & { points: L.LatLngTuple[] }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [selected, select] = useState(start);
  const [waiting, setWaiting] = useState<L.LatLng | null>(null);
  const [streets, setStreets] = useState(false);
  const [failed, setFailed] = useState(false);
  const bounds = useMemo(() => L.latLngBounds(points).pad(0.12), [points]);
  useEffect(() => {
    const view = L.map(container.current!, {
      minZoom: 9,
      zoomSnap: 0.25,
      maxZoom: 19,
      scrollWheelZoom: false,
    }).fitBounds(bounds);
    map.current = view;
    function updateDensity() {
      view.getContainer().classList.toggle("overview", view.getZoom() < 15);
    }
    view.on("zoomend", updateDensity);
    updateDensity();
    L.control.scale({ imperial: false }).addTo(view);
    points.forEach((point, i) => {
      const endpoint = i === start || i === end;
      const label = i + 1 + " · " + route.stops[i].name;
      const marker = L.marker(point, {
        title: label,
        alt: label,
        zIndexOffset: endpoint ? 500 : 0,
        icon: L.divIcon({
          className: "stopDot" + (endpoint ? " terminal" : ""),
          html: "<span>" + (i + 1) + "</span>",
          iconSize: [24, 24],
        }),
      }).addTo(view);
      const text = document.createElement("span");
      text.textContent = label;
      marker.bindTooltip(text, { direction: "top", offset: [0, -10] });
      marker.on("click", () => {
        select(i);
        view.setView(point, Math.max(16, view.getZoom()));
      });
    });
    view.on("click", (e) => setWaiting(e.latlng));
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
  return (
    <div className="mapPanel">
      <strong>No live buses currently shared</strong>
      <p>
        Awaiting verification · Zoom in for stop numbers. Road path unverified.
      </p>
      <div
        className="stopMap"
        ref={container}
        role="region"
        aria-label={route.number + " stop map"}
      />
      <div className="mapActions">
        <button onClick={() => map.current?.fitBounds(bounds)}>
          Fit route
        </button>
        <button
          aria-pressed={streets}
          onClick={() => {
            setFailed(false);
            setStreets(!streets);
          }}
        >
          {streets ? "Hide streets" : "Load streets"}
        </button>
      </div>
      <p>
        Loading streets requests the visible area from OpenStreetMap. Stop data
        stays local.
      </p>
      {failed && (
        <p role="status">
          Some street tiles couldn't load. Stops remain available.
        </p>
      )}
      <label>
        Explore a stop
        <select
          value={selected}
          onChange={(e) => {
            const i = Number(e.target.value);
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
          setWaiting(L.latLng(points[selected]));
          map.current?.setView(points[selected], 17);
        }}
      >
        Wait at selected stop
      </button>
      {waiting && (
        <div className="waiting" role="status">
          Waiting point · {waiting.lat.toFixed(5)}, {waiting.lng.toFixed(5)}
          <button onClick={() => setWaiting(null)}>Clear point</button>
        </div>
      )}
    </div>
  );
}
