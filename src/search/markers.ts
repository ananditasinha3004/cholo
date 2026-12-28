import L from "leaflet";
import type { Route } from "./search";

// Group overlapping targets in screen space. Recompute only on zoom, never
// on each animation frame. Equal-coordinate stops can be picked from a list.
export function addStops(
  view: L.Map,
  points: L.LatLngTuple[],
  route: Route,
  start: number,
  end: number,
  pick: (point: L.LatLng, index: number) => void,
) {
  const layer = L.layerGroup().addTo(view);
  function draw() {
    layer.clearLayers();
    const priority = [...new Set([start, end, ...points.keys()])];
    const buckets: { pixel: L.Point; ids: number[] }[] = [];
    for (const i of priority) {
      const pixel = view.latLngToLayerPoint(points[i]);
      const bucket = buckets.find(
        (b) =>
          Math.abs(pixel.x - b.pixel.x) < 38 &&
          Math.abs(pixel.y - b.pixel.y) < 38,
      );
      if (bucket) bucket.ids.push(i);
      else buckets.push({ pixel, ids: [i] });
    }
    for (const { ids } of buckets) {
      const i = ids[0],
        point = points[i],
        endpoint = i === start || i === end;
      const name = (j: number) => j + 1 + " · " + route.stops[j].name;
      const grouped = ids.length > 1;
      const label = grouped
        ? ids.length +
          " stops near " +
          route.stops[i].name +
          " · Zoom or choose"
        : name(i);
      const marker = L.marker(point, {
        title: label,
        alt: label,
        zIndexOffset: endpoint ? 500 : 0,
        icon: L.divIcon({
          className:
            "stopDot" +
            (endpoint ? " terminal" : "") +
            (grouped ? " stopCluster" : ""),
          html: "<span>" + (grouped ? "+" + ids.length : i + 1) + "</span>",
          iconSize: [32, 32],
        }),
      }).addTo(layer);
      const el = marker.getElement()!;
      el.setAttribute("aria-label", label);
      el.dataset.count = String(ids.length);
      const tip = document.createElement("span");
      tip.textContent = label;
      marker.bindTooltip(tip, { direction: "top", offset: [0, -12] });
      const choose = (j: number) => {
        view.closePopup();
        pick(L.latLng(points[j]), j);
      };
      function activate() {
        if (!grouped) return choose(i);
        if (view.getZoom() < view.getMaxZoom()) {
          view.setView(point, Math.min(view.getMaxZoom(), view.getZoom() + 2), {
            animate: false,
          });
          view.getContainer().focus({ preventScroll: true });
          return;
        }
        const list = document.createElement("div");
        list.className = "markerChoices";
        for (const j of ids.sort((a, b) => a - b)) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = name(j);
          button.onclick = () => choose(j);
          list.append(button);
        }
        view.openPopup(list, point);
        list.querySelector("button")?.focus();
      }
      marker.on("click", activate);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          activate();
        }
      });
    }
  }
  draw();
  view.on("zoomend", draw);
}
