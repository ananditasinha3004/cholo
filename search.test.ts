import { test } from "node:test";
import assert from "node:assert/strict";
import draft from "./src/search/s9.json";
import { search } from "./src/search/search";
const trip = (from: string, to: string) =>
  search([draft], { mode: "places", from, to });
test("all ordered pairs, reverse journeys and equal stops", () => {
  assert.equal(draft.state, "draft");
  assert.equal(draft.stops.length, 33);
  draft.stops.forEach((a, start) =>
    draft.stops.forEach((b, end) => {
      const result = trip(a.name, b.name);
      if (start < end) assert.deepEqual(result, [{ route: draft, start, end }]);
      else
        assert.match(String(result), start === end ? /different/ : /No direct/);
    }),
  );
});
test("partial names, unknown and ambiguous stops", () => {
  assert.ok(Array.isArray(trip(" ruby ", "Jadavpur")));
  assert.match(String(trip("Science City", "Ruby")), /Unknown/);
  assert.match(String(trip("Karuna", "Ruby")), /Several/);
  assert.match(String(trip("", "Ruby")), /both/);
});
test("partial bus numbers and fake suffix variant with alias", () => {
  const fake = {
    number: "S-9A",
    stops: [
      { name: "FAKE A", aliases: ["FAKE alias"] },
      { name: "FAKE B", aliases: [] },
    ],
  };
  for (const number of ["s9", "S-9", "9", "s 9"]) {
    const result = search([draft, fake], { mode: "number", number });
    assert.ok(Array.isArray(result) && result.length === 2);
  }
  assert.deepEqual(
    search([draft, fake], { mode: "places", from: "FAKE alias", to: "FAKE B" }),
    [{ route: fake, start: 0, end: 1 }],
  );
});
