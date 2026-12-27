import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

let db;
const migration = (name) =>
  readFileSync(
    new URL("../supabase/migrations/" + name, import.meta.url),
    "utf8",
  );
const rows = async (sql) => (await db.query(sql)).rows;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  await db.exec(
    migration("202612260001_test.sql").split("create extension")[0],
  );
  await db.exec(migration("202612270001_catalogue.sql"));
});
afterEach(() => db.close());

// FAKE structural tokens only. No transport data, coordinates or external connections.
const source =
  "insert into catalogue.sources values ('FAKE','FAKE','FAKE','FAKE','FAKE','FAKE',current_date)";
const places =
  "insert into catalogue.places(place_key,canonical_name,aliases,source_key) select k,k,array[k||'-alias'],'FAKE' from unnest(array['FAKE-A','FAKE-B','FAKE-C']) k";
const insert = (keys, options = {}) => {
  const {
    v = "FAKE",
    d = "FAKE",
    rev = 1,
    state = "draft",
    review = false,
    path = false,
  } = options;
  return `insert into catalogue.revisions(bus_number,variant,direction_key,revision,state,source_key,direction_evidence,place_keys,verified_on,verified_by,authorized_by,change_reason,geometry_ref)
 values ('FAKE','${v}','${d}',${rev},'${state}','FAKE','FAKE',array[${keys.map((k) => (k === null ? "null" : "'FAKE-" + k + "'")).join(",")}],${review ? "current_date,'FAKE'" : "null,null"},'FAKE','FAKE',${path ? "'FAKE'" : "null"})`;
};
const ready = { state: "verified", review: true };
const verified = "select * from catalogue.verified_order order by pos";
test("fresh catalogue is empty and inaccessible to client roles", async () => {
  assert.deepEqual(await rows(verified), []);
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    try {
      await assert.rejects(rows(verified), /permission denied/);
      await assert.rejects(db.exec(source), /permission denied/);
    } finally {
      await db.exec("reset role");
    }
  }
});
test("require source approval, place evidence and complete order", async () => {
  await assert.rejects(
    db.exec(source.replace("'FAKE',current_date", "null,current_date")),
    /not-null/,
  );
  await db.exec(source);
  await db.exec(places);
  await assert.rejects(
    db.exec(
      "insert into catalogue.places(place_key,canonical_name,source_key,point_source) values ('FAKE-X','FAKE-X','FAKE','FAKE')",
    ),
    /check constraint/,
  );
  for (const keys of [["A"], ["A", "X"], ["A", null], ["A", "A"]]) {
    await assert.rejects(
      db.exec(insert(keys)),
      /constraint|Unknown|duplicate place/,
    );
  }
  await assert.rejects(
    db.exec(insert(["A", "B"], { state: "verified" })),
    /check constraint/,
  );
  await assert.rejects(
    db.exec(insert(["A", "B"], { path: true })),
    /check constraint/,
  );
  await assert.rejects(db.exec(insert(["A", "B"], { rev: 2 })), /foreign key/);
});
test("FAKE variants, loops and asymmetric directions remain separate", async () => {
  await db.exec(source);
  await db.exec(places);
  await db.exec(insert(["A", "B", "C"]));
  assert.deepEqual(await rows(verified), []);
  await db.exec(insert(["A", "B", "C"], { ...ready, rev: 2 }));
  const route = await rows(verified);
  assert.deepEqual(
    route.map((x) => x.canonical_name),
    ["FAKE-A", "FAKE-B", "FAKE-C"],
  );
  assert.deepEqual(route[0].aliases, ["FAKE-A-alias"]);
  assert.equal(route[0].origin_key, "FAKE-A");
  assert.equal(route[0].destination_key, "FAKE-C");
  assert.equal(route[0].has_verified_path, false);
  assert.equal(route[0].latitude, null);
  await db.exec(insert(["C", "A"], { ...ready, d: "FAKE-return" }));
  await db.exec(insert(["A", "C", "A"], { ...ready, v: "FAKE-loop" }));
  assert.equal((await rows(verified)).length, 8);
  await assert.rejects(
    db.exec(insert(["C", "A"], { ...ready, d: "FAKE-return" })),
    /duplicate key/,
  );
});
test("corrections preserve history and withdrawals hide prior records", async () => {
  await db.exec(source);
  await db.exec(places);
  await db.exec(insert(["A", "B", "C"], ready));
  await assert.rejects(
    db.exec("update catalogue.places set canonical_name='FAKE'"),
    /preserve history/,
  );
  await assert.rejects(
    db.exec("update catalogue.revisions set state='withdrawn'"),
    /preserve history/,
  );
  await db.exec(insert(["A", "B", "C"], { state: "withdrawn", rev: 2 }));
  assert.equal((await rows(verified)).length, 0);
  assert.equal((await rows("select * from catalogue.revisions")).length, 2);
  assert.deepEqual(await rows("select * from fieldtest.runs"), []);
});
