import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  issues,
  needsNote,
  needsStop,
  noteLimit,
  retentionDays,
  type Issue,
} from "../src/search/issues.ts";

export const inboxPath = join(homedir(), ".cholo", "route-reports");
const lifetime = retentionDays * 86400000;
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

type Direction = { number: string; stops: string[] };
type Feed = {
  names: Record<string, string>;
  patterns: { trip?: string; id: string; number: string; ids: string[] }[];
};

// Only accept catalogue identifiers from the browser. Derive the description from the local source.
export function catalogue(root: string, feedPath?: string) {
  const folder = join(root, "src", "search");
  const osm = JSON.parse(readFileSync(join(folder, "s9.json"), "utf8"));
  const directions = new Map<string, Direction>([
    [
      "osm:osm-15351819",
      {
        number: osm.number,
        stops: osm.stops.map((s: { name: string }) => s.name),
      },
    ],
  ]);
  const path = feedPath ?? join(folder, "gtfs.local.json");
  let loaded = false;
  return (source: string, id: string) => {
    if (source === "gtfs" && !loaded && existsSync(path)) {
      const feed: Feed = JSON.parse(readFileSync(path, "utf8"));
      for (const p of feed.patterns)
        directions.set("gtfs:" + (p.trip ?? p.id), {
          number: p.number,
          stops: p.ids.map((i) => feed.names[i]),
        });
      loaded = true;
    }
    return directions.get(source + ":" + id);
  };
}

export function validate(data: unknown, lookup: ReturnType<typeof catalogue>) {
  if (!data || typeof data !== "object") return;
  const { id, source, routeId, issue, stop, note } = data as Record<
    string,
    unknown
  >;
  if (
    typeof id !== "string" ||
    !uuid.test(id) ||
    (source !== "gtfs" && source !== "osm") ||
    typeof routeId !== "string" ||
    typeof issue !== "string" ||
    !Object.hasOwn(issues, issue) ||
    typeof note !== "string" ||
    note.length > noteLimit
  )
    return;
  const kind = issue as Issue;
  const route = lookup(source, routeId);
  if (
    !route ||
    (needsNote(kind) && !note.trim()) ||
    (needsStop(kind) && stop === null)
  )
    return;
  if (
    stop !== null &&
    (typeof stop !== "number" ||
      !Number.isInteger(stop) ||
      stop < 0 ||
      stop >= route.stops.length)
  )
    return;
  return {
    id,
    source,
    routeId,
    number: route.number,
    from: route.stops[0],
    to: route.stops.at(-1)!,
    issue: issues[kind],
    stop:
      stop === null ? null : { sequence: stop + 1, name: route.stops[stop] },
    note: note.trim(),
  };
}
type Report = NonNullable<ReturnType<typeof validate>>;

export function inbox(folder: string, clock = Date.now) {
  const file = (id: string, reviewed = false) =>
    join(folder, id + (reviewed ? ".reviewed" : "") + ".json");
  function list() {
    if (!existsSync(folder)) return [];
    const rows = [];
    for (const filename of readdirSync(folder)) {
      const id = filename.split(".")[0];
      if (
        !uuid.test(id) ||
        ![id + ".json", id + ".reviewed.json"].includes(filename)
      )
        continue;
      const path = join(folder, filename);
      const { created, report } = JSON.parse(readFileSync(path, "utf8")) as {
        created: number;
        report: Report;
      };
      if (clock() - created >= lifetime) {
        rmSync(path, { force: true });
        continue;
      }
      rows.push({
        created,
        report,
        reviewed: filename.endsWith(".reviewed.json"),
      });
    }
    return rows.sort((a, b) => b.created - a.created);
  }
  function submit(report: Report) {
    const rows = list();
    const existing = rows.find((row) => row.report.id === report.id);
    if (existing)
      return JSON.stringify(existing.report) === JSON.stringify(report)
        ? 200
        : 409;
    if (rows.filter((r) => clock() - r.created < 60000).length >= 10)
      return 429;
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(
      file(report.id),
      JSON.stringify({ created: clock(), report }),
      { flag: "wx", mode: 0o600 },
    );
    return 201;
  }
  function manage(action: "review" | "delete", reference: string) {
    const hits = list().filter((r) => r.report.id.startsWith(reference));
    if (reference.length < 8 || hits.length !== 1)
      throw Error("Use a unique reference of at least eight characters.");
    const { report, reviewed } = hits[0];
    const path = file(report.id, reviewed);
    if (action === "delete") rmSync(path);
    else if (!reviewed) renameSync(path, file(report.id, true));
  }
  return { list, submit, manage };
}
