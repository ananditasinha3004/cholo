// Run from the repo root. Only the reviewed draft fixture is eligible.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  const read = (path) => readFileSync(path, "utf8");
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  await db.exec(
    read("supabase/migrations/202612260001_test.sql").split(
      "create extension",
    )[0],
  );
  await db.exec(read("supabase/migrations/202612270001_catalogue.sql"));
  await db.exec(read("catalogue/s9-osm-draft.sql"));
  const { rows: stops } =
    await db.query(`select canonical_name as name, to_json(aliases) as aliases
 from catalogue.revisions r cross join lateral unnest(r.place_keys) with ordinality as s(k,pos)
 join catalogue.places p on p.place_key=s.k
 where r.bus_number='S-9' and r.variant='osm-15351819' and r.revision=1
 and r.source_key='osm-relation-15351819-v19-2026-12-27' and r.state='draft' and r.verified_on is null
 order by pos`);
  assert.equal(stops.length, 33);
  assert.equal(
    (await db.query("select * from catalogue.verified_order")).rows.length,
    0,
  );
  const data =
    JSON.stringify({ number: "S-9", state: "draft", stops }, null, 2) + "\n";
  const file = "src/search/s9.json";
  if (process.argv.includes("--check")) assert.equal(read(file), data);
  else writeFileSync(file, data);
} finally {
  await db.close();
}
