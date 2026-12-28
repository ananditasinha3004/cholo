import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import draft from "./src/search/s9.json";
import osm from "./src/search/s9-map.json";
import osmRoads from "./src/search/s9-roads.json";
import {
  fillGaps,
  estimatedReplay,
  replayPaths,
  roadReplay,
} from "./src/search/road";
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

test("replay follows a corner by distance between projected stops", () => {
  const road = roadReplay(
    [
      [0.00001, 0.001],
      [0.001, 0.004],
    ],
    [
      [0, 0],
      [0, 0.002],
      [0, 0.004],
      [0.002, 0.004],
    ],
  );
  const along = road[1].incoming!;
  assert.deepEqual(along(0), road[0].point);
  assert.deepEqual(along(1), road[1].point);
  assert.deepEqual(along(0.5), [0, 0.003]);
  assert.ok(Math.abs(along(0.75)[0]) < 1e-9);
  assert.equal(along(0.75)[1], 0.004);
  assert.ok(Math.abs(along(0.875)[0] - 0.0005) < 1e-9);
  assert.equal(along(0.875)[1], 0.004);
});
test("missing, distant and reversed geometry skip movement", () => {
  const shape: [number, number][] = [
    [0, 0],
    [0, 0.004],
  ];
  assert.equal(roadReplay(shape)[1].incoming, undefined);
  assert.equal(roadReplay([shape[1], shape[0]], shape)[1].incoming, undefined);
  const gap = roadReplay([shape[0], [0.002, 0.001], shape[1]], shape);
  assert.deepEqual(gap[1].point, [0.002, 0.001]);
  assert.ok(gap.every((stop) => !stop.incoming));
});

test("disconnected road sections never interpolate across a gap", () => {
  const replay = replayPaths(
    [
      [0, 0],
      [0, 0.01],
      [0, 0.02],
      [0, 0.03],
    ],
    [
      [
        [0, 0],
        [0, 0.01],
      ],
      [
        [0, 0.02],
        [0, 0.03],
      ],
    ],
  );
  assert.deepEqual(
    replay.map((stop) => !!stop.incoming),
    [false, true, false, true],
  );
});

test("estimated trips preserve direction, repeated stops and separate legs", () => {
  const a: [number, number] = [22, 88],
    b: [number, number] = [22, 88.01],
    bend: [number, number] = [22.01, 88.01];
  const stops = [a, b, a];
  const replay = estimatedReplay(stops, [
    [a, b],
    [b, bend, a],
  ])!;
  assert.deepEqual(replay[1].incoming!(1), replay[2].incoming!(0));
  assert.ok(replay[2].incoming!(0.5)[0] > 22);
  assert.equal(
    estimatedReplay(stops, [
      [a, b],
      [bend, a],
    ]),
    undefined,
  );
  assert.equal(estimatedReplay(stops, [[a, b]]), undefined);
  assert.equal(
    estimatedReplay(stops, [
      [a, b],
      [b, b],
    ]),
    undefined,
  );
});

function checkTrip(replay: ReturnType<typeof roadReplay>, id: string) {
  for (let i = 1; i < replay.length; i++) {
    const incoming = replay[i].incoming;
    assert.ok(incoming && incoming.total > 0, id + " leg " + i);
    assert.deepEqual(incoming(0), replay[i - 1].point);
    assert.deepEqual(incoming(1), replay[i].point);
    assert.ok(incoming(0.5).every(Number.isFinite));
  }
}

test("the standalone S-9 draft has no breaks and rejects distant joins", () => {
  const raw = replayPaths(
    osm.points as [number, number][],
    osm.paths as [number, number][][],
  );
  const filled = fillGaps(raw, osmRoads)!;
  checkTrip(filled, "S-9");
  assert.equal(filled.filter((s) => s.incoming?.estimated).length, 12);
  assert.equal(
    fillGaps(raw, {
      ...osmRoads,
      0: [
        [22, 88],
        [22, 88.1],
      ],
    }),
    undefined,
  );
});

const localFile = "src/search/gtfs.local.json";
test(
  "every local trip has a continuous path through all stops",
  { skip: !existsSync(localFile) },
  (t) => {
    const feed = JSON.parse(readFileSync(localFile, "utf8"));
    if (!feed.patches) return t.skip("No local gap data installed");
    let count = 0,
      gaps = 0,
      extended = 0;
    for (const p of feed.patterns) {
      const points = p.ids.map((id: string) => feed.coordinates[id]);
      const raw = roadReplay(points, feed.shapes[p.shape]);
      const missing = raw.slice(1).filter((s) => !s.incoming).length;
      const full = feed.estimates[p.trip],
        patch = feed.patches[p.trip];
      assert.equal(!!full, missing === points.length - 1, p.trip);
      assert.equal(!!patch, missing > 0 && !full, p.trip);
      const replay = full
        ? estimatedReplay(points, full)
        : patch
          ? fillGaps(
              raw,
              Object.fromEntries(
                Object.entries(patch).map(([i, k]) => [
                  i,
                  feed.roadSections[k as number],
                ]),
              ),
            )
          : raw;
      assert.ok(replay, p.trip);
      checkTrip(replay, p.trip);
      if (patch) {
        gaps += missing;
        extended += Object.keys(patch).length - missing;
        for (let i = 1; i < raw.length; i++) {
          if (!replay[i].incoming!.estimated)
            assert.deepEqual(
              replay[i].incoming!.path.slice(1, -1),
              raw[i].incoming!.path.slice(1, -1),
            );
        }
      }
      count += points.length - 1;
    }
    t.diagnostic(
      feed.patterns.length +
        " trips, " +
        count +
        " connected legs, " +
        gaps +
        " gaps filled and " +
        extended +
        " adjoining sections rerouted",
    );
  },
);

import {
  arrivalText,
  offsetNote,
  distanceText,
  previewRemaining,
  reportRemaining,
  travelTime,
  dwellMs,
} from "./src/search/arrival";

test("preview counts travel and intermediate pauses through arrival and departure", () => {
  const road = estimatedReplay(
    [
      [0, 0],
      [0, 0.001],
      [0, 0.01],
    ],
    [
      [
        [0, 0],
        [0, 0.001],
      ],
      [
        [0, 0.001],
        [0, 0.01],
      ],
    ],
  )!;
  assert.equal(
    previewRemaining(road, 1, 1000, 2),
    2000 + dwellMs + travelTime(road[2]),
  );
  assert.equal(arrivalText(previewRemaining(road, 1, 3100, 1)), "At stop");
  assert.equal(arrivalText(previewRemaining(road, 2, 1, 1)), "Stop passed");
  assert.equal(arrivalText(previewRemaining(road, 1, 0, 0)), "At stop");
  assert.equal(
    arrivalText(previewRemaining(road, 2, travelTime(road[2]), 2)),
    "At stop",
  );
  assert.equal(distanceText(175), "175 m");
  assert.equal(distanceText(1750), "1.8 km");
});

test("shared estimates follow report speed and expire when the next report is overdue", () => {
  assert.equal(arrivalText(reportRemaining(1, 5, 3000, 1)), "ETA 1 min 17 s");
  assert.equal(arrivalText(reportRemaining(1, 5, 1500, 10)), "ETA 7 s");
  assert.equal(arrivalText(reportRemaining(2, 2, 500, 10)), "At stop");
  assert.equal(arrivalText(reportRemaining(3, 2, 500, 10)), "Stop passed");
  assert.equal(arrivalText(reportRemaining(1, 5, 2000, 10)), "ETA unavailable");
  assert.equal(arrivalText(reportRemaining(1, 5, 41000, 1)), "ETA unavailable");
});

test("estimated road positions outside the stop matching tolerance are labelled", () => {
  assert.equal(arrivalText(0, 17), "At stop");
  assert.equal(offsetNote(17), "");
  assert.equal(arrivalText(0, 81), "At estimated point");
  assert.equal(arrivalText(-1, 81), "Estimated point passed");
  assert.match(offsetNote(81), /81 m from the listed stop/);
  assert.equal(arrivalText(null, 81), "ETA unavailable");
});

import { decodeHistory, remember } from "./src/search/recent";
import { directStops, indexStops, suggest } from "./src/search/suggestions";
import type { Query } from "./src/search/search";

test("recent searches respect direction, mode, duplicate ordering and the five-item limit", () => {
  const trip: Query = { mode: "places", from: "Dhapa", to: "Ruby" };
  const reverse: Query = { mode: "places", from: "Ruby", to: "Dhapa" };
  const bus: Query = { mode: "number", number: "S-9" };
  const stop: Query = { mode: "stop", value: "Ruby" };
  const list = remember([trip, bus, reverse, stop], {
    mode: "number",
    number: "s 9",
  });
  assert.deepEqual(list.slice(1), [trip, reverse, stop]);
  const latest = remember(remember(list, { mode: "stop", value: "Dhapa" }), {
    mode: "number",
    number: "46B",
  });
  assert.deepEqual(latest.slice(2), list.slice(0, 3));
  assert.deepEqual(
    decodeHistory(
      JSON.stringify([
        null,
        { mode: "places", to: 1 },
        { mode: "stop", value: "" },
        ...latest,
        trip,
      ]),
    ),
    latest,
  );
});
test("suggestions use aliases, landmark words, abbreviations and explicit spelling choices", () => {
  const routes = [
    {
      number: "test",
      stops: [
        { name: "Sealdah Railway Station", aliases: ["East terminal"] },
        { name: "Lake Park", aliases: [] },
        { name: "KPC Hospital", aliases: [] },
        { name: "Lake Park", aliases: [] },
      ],
    },
  ];
  const index = indexStops(routes);
  for (const text of ["Sealdah stn", "stn seald", "rly", "east ter"]) {
    assert.equal(suggest(index, text)[0].name, "Sealdah Railway Station");
    assert.ok(
      Array.isArray(
        search(routes, { mode: "places", from: text, to: "KPC hosp" }),
      ),
    );
  }
  assert.equal(suggest(index, "lake").length, 1);
  assert.equal(suggest(index, "Sealdha")[0].close, true);
  assert.match(
    String(search(routes, { mode: "stop", value: "Sealdha" })),
    /Unknown/,
  );
  assert.deepEqual(suggest(index, "??"), []);
});
test("direct suggestions respect stop order in both fields and keep exact names first", () => {
  const index = indexStops([draft]);
  const to = directStops([draft], "Dhapa", false);
  const from = directStops([draft], "Dhapa", true);
  assert.ok(to.has("Ruby") && !from.has("Ruby"));
  assert.ok(from.has("Salt Lake Stadium") && !to.has("Salt Lake Stadium"));
  assert.equal(suggest(index, "park", to)[0].direct, true);
  assert.equal(
    suggest(index, "Karunamoyee", new Set(["Karunamoyee 1"]))[0].name,
    "Karunamoyee",
  );
});

import { closest, locations } from "./src/search/distance";
const line = (number: string, ...ids: string[]) => ({
  number,
  stops: ids.map((id) => ({ name: id.split(".")[0], id, aliases: [] })),
});
test("direct journeys precede changes and each pair uses its shortest shared transfer", () => {
  const first = line("1", "A", "X", "Y"),
    second = line("2", "X", "Z", "Y", "B"),
    direct = line("3", "A", "C", "B");
  const q = { mode: "places", from: "A", to: "B" } as const;
  assert.deepEqual(search([first, second, direct], q), [
    { route: direct, start: 0, end: 2 },
    {
      route: first,
      start: 0,
      end: 2,
      second: { route: second, start: 2, end: 3 },
    },
  ]);
  assert.deepEqual(search([first, second], q), [
    {
      route: first,
      start: 0,
      end: 2,
      second: { route: second, start: 2, end: 3 },
    },
  ]);
});
test("changes reject reversed legs, different platforms with identical names and same buses", () => {
  for (const routes of [
    [line("1", "X", "A"), line("2", "X", "B")],
    [line("1", "A", "X"), line("2", "B", "X")],
    [line("1", "A", "X.1"), line("2", "X.2", "B")],
    [line("1", "A", "X"), line("1", "X", "B")],
  ])
    assert.match(
      String(search(routes, { mode: "places", from: "A", to: "B" })),
      /No direct/,
    );
});
test("nearby names combine only buses within range and sort by nearest distance", () => {
  const stops = locations(
    [line("1", "X", "A"), line("2", "A", "X.2"), line("3", "Y")],
    (r) =>
      r.number === "1"
        ? [
            [0, 0.004],
            [0, 0],
          ]
        : r.number === "2"
          ? [
              [0, 0],
              [0, 0.02],
            ]
          : undefined,
  );
  const results = closest(stops, [0, 0], 500);
  assert.deepEqual(
    results.map((r) => [r.name, [...r.buses]]),
    [
      ["A", ["1", "2"]],
      ["X", ["1"]],
    ],
  );
  assert.equal(Math.round(results[1].distance), 445);
  assert.deepEqual(closest(stops, [1, 1], 500), []);
});

import { catalogueStops } from "./src/search/places";
import { resolveNames } from "./src/search/suggestions";

test("literal bus numbers precede similar lines and Bengali digits work", () => {
  const routes = [
    line("21-1", "A", "X"),
    line("211", "X", "B"),
    line("211A", "X", "C"),
    line("46B", "A", "B"),
    line("C-46B", "C", "A"),
  ];
  for (const [number, first] of [
    ["211", "211"],
    ["২১১", "211"],
    ["21-1", "21-1"],
    ["৪৬বি", "46B"],
  ]) {
    const found = search(routes, { mode: "number", number });
    assert.ok(Array.isArray(found));
    assert.equal(found[0].route.number, first);
  }
  const quick = search(routes, { mode: "number", number: "46B", exact: true });
  assert.ok(Array.isArray(quick));
  assert.equal(quick.length, 1);
  assert.equal(
    remember([{ mode: "number", number: "21-1" }], {
      mode: "number",
      number: "211",
    }).length,
    2,
  );
  const options = search(routes.slice(0, 2), {
    mode: "places",
    from: "A",
    to: "B",
  });
  assert.ok(Array.isArray(options) && options[0].second);
});
test("area labels split distant names, preserve original IDs and combine spelling variants locally", () => {
  const m = catalogueStops(
    {
      a: "Lake Town",
      b: "Laketown",
      c: "Lake Town",
      x: "Howrah Station",
      y: "Gol Park",
      z: "Market",
    },
    {
      a: [22.5994, 88.4064],
      b: [22.5994, 88.4064],
      c: [22.8, 88.5],
      x: [22.58, 88.34],
      y: [22.5995, 88.4064],
      z: [22.8, 88.499],
    },
  );
  assert.equal(m.get("a")!.name, m.get("b")!.name);
  assert.notEqual(m.get("a")!.name, m.get("c")!.name);
  assert.equal(m.get("b")!.original, "Laketown");
  assert.equal(m.get("b")!.id, "b");
  const routes = [{ number: "X", stops: [...m.values()] }];
  for (const v of ["Lake Town", "lake town", "লেকটাউন"])
    assert.equal(resolveNames(routes, v).size, 2);
  assert.deepEqual([...resolveNames(routes, "হাওড়া")], ["Howrah Station"]);
});
test("Nearby handoff, transfer hints, swap and history honor the selected platform set", () => {
  const routes = [
    line("local", "P.1", "X"),
    line("far", "P.2", "Y"),
    line("return", "X", "P.2"),
  ];
  const q: Query = {
    mode: "places",
    from: "P",
    to: "Y",
    fromIds: ["P.1"],
    recentId: "ref",
  };
  assert.deepEqual(decodeHistory(JSON.stringify([q])), [q]);
  assert.match(String(search(routes, q)), /No direct/);
  assert.match(
    String(
      search(routes, { mode: "places", from: "X", to: "P", toIds: q.fromIds }),
    ),
    /No direct/,
  );
  assert.deepEqual([...directStops(routes, "P", false, q.fromIds)], ["X"]);
  const at = search(routes, { mode: "stop", value: "P", ids: q.fromIds });
  assert.ok(Array.isArray(at));
  assert.deepEqual(
    at.map((j) => j.route.number),
    ["local"],
  );
  const nearby = closest(
    locations(routes, (r) =>
      r.number === "local"
        ? [
            [22, 88],
            [22, 89],
          ]
        : [
            [22, 89],
            [22, 89],
          ],
    ),
    [22, 88],
    500,
  );
  assert.deepEqual(nearby[0].ids, ["P.1"]);
});
test(
  "Kolkata boarding and bilingual lookup regressions",
  { skip: !existsSync(localFile) },
  () => {
    const feed = JSON.parse(readFileSync(localFile, "utf8"));
    const stops = catalogueStops(feed.names, feed.coordinates);
    const routes = feed.patterns.map(
      (p: { number: string; ids: string[] }) => ({
        number: p.number,
        stops: p.ids.map((id) => stops.get(id)!),
      }),
    );
    const near = closest(
      locations(routes, (r) => r.stops.map((s) => feed.coordinates[s.id!])),
      [22.514476, 88.364867],
      500,
    ).find((s) => s.name.startsWith("Panchanantala"))!;
    assert.ok(near.name.includes("Gol Park"));
    const trips = search(routes, {
      mode: "places",
      from: near.name,
      fromIds: near.ids,
      to: "Behala Chowrasta",
    });
    assert.ok(Array.isArray(trips) && trips.length);
    assert.ok(
      trips.every(
        (j) =>
          near.ids.includes(j.route.stops[j.start].id!) &&
          j.route.number !== "21",
      ),
    );
    const choices = (from: string, to: string) => {
      const result = search(routes, { mode: "places", from, to });
      assert.ok(Array.isArray(result));
      return result.filter((j) => !j.second).map((j) => j.route.number);
    };
    for (const name of ["Laketown", "lake town", "লেক টাউন"]) {
      assert.deepEqual(
        choices("Howrah Station", "Lake Town"),
        choices("হাওড়া", name),
      );
      assert.deepEqual(
        choices("Sealdah Railway Station", "Lake Town"),
        choices("শিয়ালদহ", name),
      );
    }
    for (const term of [
      "Kolkata Airport",
      "কলকাতা বিমানবন্দর",
      "Salt Lake Sector 5",
      "সেক্টর ৫",
      "Salt Lake Stadium",
      "Victoria Memorial",
    ])
      assert.equal(resolveNames(routes, term).size, 1, term);
  },
);
