export const issues = {
  missing: "Missing stop",
  skipped: "Bus doesn’t serve this stop",
  name: "Incorrect stop name",
  order: "Stops in the wrong order",
  path: "Incorrect map or road",
  direction: "Wrong direction or destination",
  number: "Incorrect bus number",
  other: "Other route issue",
};
export type Issue = keyof typeof issues;
export function needsStop(issue: Issue) {
  return issue === "skipped" || issue === "name";
}
export function needsNote(issue: Issue) {
  return issue === "missing" || issue === "other";
}
export const noteLimit = 400;
export const retentionDays = 30;
