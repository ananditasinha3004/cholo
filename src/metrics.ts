export type Reading = {
  fix: number;
  received: number;
  accuracy: number;
  callbacks: number;
  repeats: number;
  hidden: boolean;
  intervals: number[];
};
export function metrics(start: number, end: number, events: Reading[]) {
  let covered = 0,
    last = start,
    through = start,
    gap = 0;
  for (const e of events) {
    if (e.received > end) break;
    const until = Math.min(end, e.fix + 60000);
    covered += Math.max(0, until - Math.max(through, e.received));
    through = Math.max(through, until);
    gap = Math.max(gap, e.received - last);
    last = e.received;
  }
  return {
    fresh: (100 * covered) / Math.max(1, end - start),
    gap: Math.max(gap, end - last) / 1000,
  };
}
