import L from "leaflet";
import { heading, type roadReplay } from "./road";

export type Road = ReturnType<typeof roadReplay>;
type Leg = NonNullable<Road[number]["incoming"]>;

export function busIcon(old = false) {
  return L.divIcon({
    className: "busPin" + (old ? " stale" : ""),
    iconSize: [48, 48],
    html: `<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
 <path d="M18 5 24 0 30 5" fill="#054d51" stroke="#fff" stroke-width="1.6"/>
 <g stroke="#132f3d" stroke-width="2" stroke-linecap="round">
 <path d="M15 14h-3v3m21-3h3v3M14 20v4m20-4v4M14 34v4m20-4v4"/>
 <rect x="14.5" y="7" width="19" height="37" rx="5" fill="#ffb721" stroke="white" stroke-width="2.8"/>
 <rect x="14.5" y="7" width="19" height="37" rx="5" fill="#ffb721" stroke-width="1.2"/>
 </g>
 <path fill="#133746" d="M16 14q8-3 16 0l-1 5H17zM16 20h2v17h-2zm14 0h2v17h-2zm-13 18h14v3H17z"/>
 <path fill="#548698" d="M18 14h7l-4 4h-4z"/>
 <rect x="19" y="20" width="10" height="17" rx="2" fill="#ffda66"/>
 <path stroke="#cb8515" d="M21 24h6m-6 2h6m-6 6h6m-6 2h6"/>
 <path stroke="white" stroke-width="2" d="M17 11h4m6 0h4"/>
 <path stroke="#d32b21" stroke-width="2" d="M16 41h4m8 0h4"/>
 </svg>`,
  });
}

export function steer(marker: L.Marker, leg: Leg, t: number) {
  const svg = marker.getElement()?.querySelector("svg");
  if (svg) svg.style.transform = "rotate(" + heading(leg, t) + "deg)";
}

// Only draw sections with consecutive matches, leaving gaps in the draft visible.
export function drawRoad(view: L.Map, road: Road, trip?: [number, number]) {
  const lines = road.flatMap((r) => (r.incoming ? [r.incoming.path] : []));
  const group = L.layerGroup().addTo(view);
  for (const [color, weight] of [
    ["#ffffff", 9],
    [trip ? "#94aaa9" : "#087b77", 5],
  ] as const)
    L.polyline(lines, {
      color,
      weight,
      interactive: false,
      smoothFactor: 0,
    }).addTo(group);
  if (trip) {
    const segment = road
      .slice(trip[0] + 1, trip[1] + 1)
      .flatMap((r) => (r.incoming ? [r.incoming.path] : []));
    if (segment.length)
      L.polyline(segment, {
        color: "#006a62",
        weight: 6,
        interactive: false,
        smoothFactor: 0,
      }).addTo(group);
  }
  return group;
}
