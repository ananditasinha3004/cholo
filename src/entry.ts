// The public domain serves the planner at / without a second document load.
// Keep the existing invitation URL and local phone tests on the pilot.
if (location.hostname === "cholo.ananditaa.xyz") {
  await import("./search/main");
} else {
  document.title = "Ride test · Kolkata Bus Tracker";
  await import("./main");
}
export {};
