// Local GTFS shapes are draft geometry for the simulation only.
type Point = [number, number];
type Match = { point: Point; offset: number };
export const maxOffsetMetres = 30;
const delta = (a: Point, b: Point): Point => [
  (b[0] - a[0]) * 111_200,
  (b[1] - a[1]) * 111_200 * Math.cos((a[0] * Math.PI) / 180),
];
function interpolate(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

// Match to a segment, since a stop can lie between two widely spaced vertices.
function nearest(stop: Point, shape: Point[]) {
  let best: Match | undefined;
  let distance = maxOffsetMetres;
  for (let i = 0; i < shape.length - 1; i++) {
    const a = shape[i],
      b = shape[i + 1];
    const [x, y] = delta(a, b),
      [u, v] = delta(a, stop);
    const squared = x * x + y * y;
    if (!squared) continue;
    const t = Math.max(0, Math.min(1, (x * u + y * v) / squared));
    const d = Math.hypot(u - t * x, v - t * y);
    if (d < distance) {
      distance = d;
      best = { point: interpolate(a, b, t), offset: i + t };
    }
  }
  return best;
}

function leg(shape: Point[], a: Match, b: Match) {
  const path = [
    a.point,
    ...shape.slice(Math.floor(a.offset) + 1, Math.ceil(b.offset)),
    b.point,
  ];
  return pathLeg(path);
}

// Long regional sections can have thousands of vertices. Find the current
// segment by cumulative distance instead of scanning the path on each frame.
function pathLeg(path: Point[], estimated = false) {
  const ends = [0];
  for (let i = 1; i < path.length; i++)
    ends.push(ends[i - 1] + Math.hypot(...delta(path[i - 1], path[i])));
  const total = ends[ends.length - 1];
  const sample = (fraction: number): Point => {
    if (fraction <= 0) return path[0];
    if (fraction >= 1) return path[path.length - 1];
    const target = fraction * total;
    let lo = 0,
      hi = ends.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (ends[mid] <= target) lo = mid;
      else hi = mid;
    }
    return interpolate(
      path[lo],
      path[hi],
      (target - ends[lo]) / (ends[hi] - ends[lo]),
    );
  };
  return Object.assign(sample, { path, total, estimated });
}

// Each offline estimate is already split at its ordered stop waypoints.
// Re-matching it to a single polyline could select the wrong side of a loop.
export function estimatedReplay(stops: Point[], legs: Point[][]) {
  if (!legs.length || legs.length !== stops.length - 1) return;
  const result: ReturnType<typeof replayPaths> = [
    { point: legs[0][0], incoming: undefined },
  ];
  for (const path of legs) {
    const last = result[result.length - 1].point;
    if (path.length < 2 || last[0] !== path[0][0] || last[1] !== path[0][1])
      return;
    const incoming = pathLeg(path, true);
    if (!(incoming.total > 0 && Number.isFinite(incoming.total))) return;
    result.push({ point: path[path.length - 1], incoming });
  }
  return result;
}

export type GapPaths = Record<number, Point[]>;

// Road estimates share their exact endpoints with adjoining draft segments.
// Keep every interior draft vertex and reject broken or stale joins.
export function fillGaps(
  draft: ReturnType<typeof replayPaths>,
  patches: GapPaths,
) {
  const paths: Point[][] = [];
  for (let i = 0; i < draft.length - 1; i++) {
    const path = patches[i] ?? draft[i + 1].incoming?.path;
    if (!path || path.length < 2) return;
    paths.push(path.slice());
  }
  for (let i = 1; i < paths.length; i++) {
    const previous = paths[i - 1],
      next = paths[i];
    const end = previous[previous.length - 1];
    const distance = Math.hypot(...delta(end, next[0]));
    if (distance > 12.5 || (patches[i - 1] && patches[i] && distance > 0))
      return;
    if (patches[i]) previous[previous.length - 1] = next[0];
    else next[0] = end;
  }
  const result = estimatedReplay(
    draft.map((s) => s.point),
    paths,
  );
  if (result)
    for (let i = 1; i < result.length; i++)
      result[i].incoming!.estimated = !!patches[i - 1];
  return result;
}

export function roadReplay(stops: Point[], shape: Point[] = []) {
  return replayPaths(stops, [shape]);
}

export function replayPaths(stops: Point[], paths: Point[][]) {
  const matches = stops.map((stop) => {
    let best;
    let distance = Infinity;
    for (const path of paths) {
      const match = nearest(stop, path);
      if (!match) continue;
      const d = Math.hypot(...delta(stop, match.point));
      if (d < distance) {
        best = { ...match, path };
        distance = d;
      }
    }
    return best;
  });
  return matches.map((match, i) => {
    const previous = matches[i - 1];
    return {
      point: match?.point ?? stops[i],
      // Never invent a shortcut across a gap or a reversed match.
      incoming:
        match &&
        previous &&
        match.path === previous.path &&
        match.offset > previous.offset
          ? leg(match.path, previous, match)
          : undefined,
    };
  });
}

// Average the direction over a short section so the vehicle steers through bends.
export function heading(sample: (t: number) => Point, t: number) {
  const [north, east] = delta(
    sample(Math.max(0, t - 0.025)),
    sample(Math.min(1, t + 0.025)),
  );
  return (Math.atan2(east, north) * 180) / Math.PI;
}
