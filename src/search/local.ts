import type { Route } from "./search";
type Feed = {
  status: string;
  names: Record<string, string>;
  patterns: {
    number: string;
    agency: string;
    id: string;
    ids: string[];
    state: string;
  }[];
};
const files = import.meta.glob<Feed>("./gtfs.local.json", {
  eager: true,
  import: "default",
});
const feed = files["./gtfs.local.json"];
export const local: Route[] = [];
if (feed) {
  if (feed.status !== "Awaiting verification")
    throw Error("Unexpected feed status");
  const stops = new Map(
    Object.entries(feed.names).map(([id, name]) => [
      id,
      { id, name, aliases: [] },
    ]),
  );
  for (const { ids, state, ...route } of feed.patterns) {
    if (state !== "draft") throw Error("Expected draft");
    local.push({ ...route, stops: ids.map((id) => stops.get(id)!) });
  }
  local.sort((a, b) =>
    a.number.localeCompare(b.number, "en", { numeric: true }),
  );
}
