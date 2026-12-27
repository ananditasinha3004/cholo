import L from "leaflet";
import type { Route } from "./search";

// Use only draft stop names. Reserve room for controls, the bus and the waiting pin.
export function labelStops(
  view: L.Map,
  route: Route,
  points: L.LatLngTuple[],
  buses: number[],
  waiting: L.LatLng | null,
  waitingName: string,
  selected: number,
  quiet: boolean,
) {
  const labels = L.layerGroup().addTo(view);
  const priority = [
    0,
    points.length - 1,
    selected,
    ...points.flatMap((_, i) =>
      /lake town$|park|hospital|railway|science city|ultadanga|kankurgachi more|city centre/i.test(
        route.stops[i].name,
      )
        ? [i]
        : [],
    ),
    ...points.keys(),
  ];
  function draw() {
    labels.clearLayers();
    const { x: w, y: h } = view.getSize();
    const pixel = (p: L.LatLngExpression) => view.latLngToContainerPoint(p);
    const occupied = [
      L.bounds([0, 0], [55, 94]),
      L.bounds([0, h - 28], [w, h]),
      ...buses.map((i) => {
        const p = pixel(points[i]);
        return L.bounds(p.subtract([27, 60]), p.add([27, 5]));
      }),
    ];
    function label(p: L.LatLngExpression, name: string, pin = false) {
      const at = pixel(p);
      if (at.x < 0 || at.x > w || at.y < 0 || at.y > h) return;
      const text = document.createElement("span");
      text.textContent = name;
      for (const direction of (at.x > w / 2
        ? ["left", "right", "bottom", "top"]
        : ["right", "left", "bottom", "top"]) as L.Direction[]) {
        const offset: L.PointExpression =
          direction === "left"
            ? [-10, 0]
            : direction === "right"
              ? [10, 0]
              : direction === "bottom"
                ? [0, 14]
                : [0, -14];
        const tip = L.tooltip({
          direction,
          offset,
          permanent: true,
          opacity: 1,
          className: pin ? "waitingLabel" : "placeLabel",
        })
          .setLatLng(p)
          .setContent(text)
          .addTo(labels);
        const el = tip.getElement()!;
        const origin = view.getContainer().getBoundingClientRect(),
          rect = el.getBoundingClientRect();
        const box = L.bounds(
          [rect.left - origin.left - 4, rect.top - origin.top - 4],
          [rect.right - origin.left + 4, rect.bottom - origin.top + 4],
        );
        if (
          box.min!.x >= 0 &&
          box.min!.y >= 0 &&
          box.max!.x <= w &&
          box.max!.y <= h &&
          !occupied.some((b) => b.intersects(box))
        ) {
          occupied.push(box);
          return;
        }
        labels.removeLayer(tip);
      }
    }
    if (waiting) label(waiting, waitingName, true);
    if (quiet) return;
    for (const p of points) {
      const at = pixel(p);
      occupied.push(L.bounds(at.subtract([7, 7]), at.add([7, 7])));
    }
    let count = 0;
    for (const i of new Set(priority)) {
      if (waiting?.equals(points[i]) || buses.includes(i)) continue;
      if (count >= Math.min(6, Math.max(3, Math.round((w * h) / 75000)))) break;
      const size = labels.getLayers().length;
      label(points[i], route.stops[i].name);
      if (labels.getLayers().length > size) count++;
    }
  }
  draw();
  view.on("moveend resize", draw);
  return () => {
    view.off("moveend resize", draw);
    labels.remove();
  };
}
