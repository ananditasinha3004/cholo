import { maxOffsetMetres } from "./road";
import type { Road } from "./vehicle";

export const dwellMs = 850;
export const reportInterval = 20000;
export function travelTime(segment: Road[number]) {
  return segment.incoming
    ? Math.min(18000, Math.max(3000, segment.incoming.total * 18))
    : 1500;
}

export function previewRemaining(
  road: Road,
  next: number,
  elapsed: number,
  arrival: number,
) {
  if (next > arrival)
    return next === arrival + 1 &&
      (arrival === 0 ? elapsed <= 0 : next === road.length)
      ? 0
      : -1;
  let ms = travelTime(road[next]) - elapsed;
  for (let i = next + 1; i <= arrival; i++) ms += dwellMs + travelTime(road[i]);
  return Math.max(0, ms);
}

export function reportRemaining(
  index: number,
  arrival: number,
  age: number,
  speed: 1 | 10,
) {
  const interval = reportInterval / speed;
  if (age >= interval) return null;
  return (
    (arrival - index) * interval - (arrival > index ? Math.max(0, age) : 0)
  );
}

export function distanceText(metres: number) {
  return metres < 1000
    ? Math.round(metres) + " m"
    : (metres / 1000).toFixed(1) + " km";
}
export function arrivalText(ms: number | null, offset = 0) {
  if (ms === null) return "ETA unavailable";
  if (offset > maxOffsetMetres && ms <= 0)
    return ms === 0 ? "At estimated point" : "Estimated point passed";
  if (ms < 0) return "Stop passed";
  if (ms === 0) return "At stop";
  const seconds = Math.ceil(ms / 1000);
  return (
    "ETA " +
    (seconds >= 60 ? Math.floor(seconds / 60) + " min " : "") +
    (seconds % 60) +
    " s"
  );
}

export function offsetNote(offset = 0) {
  return offset > maxOffsetMetres
    ? "Simulated arrival point is " +
        distanceText(offset) +
        " from the listed stop."
    : "";
}
