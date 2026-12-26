import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { handler } from "./supabase/functions/tracker/handler";
import { metrics } from "./src/metrics";

const sql = readFileSync("supabase/migrations/202612260001_test.sql", "utf8");
test("PostgreSQL access, expiry, filtering and retention", async () => {
  const db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role;" +
      sql.split("create extension")[0],
  );
  const id = crypto.randomUUID();
  const call = async (action: string, payload = {}) =>
    (
      await db.query("select public.field_run($1,$2,$3) as r", [
        action,
        id,
        JSON.stringify(payload),
      ])
    ).rows[0].r;
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(call("results"), /permission denied/);
    await assert.rejects(
      db.exec("select * from fieldtest.runs"),
      /permission denied/,
    );
    await db.exec("reset role");
  }
  const start = async () => {
    await db.exec("set role service_role");
    await call("start", { platform: "fake", scenario: "fake" });
    await db.exec("reset role");
  };
  await start();
  const fix = Date.now();
  assert.equal((await call("fix", { fix: fix - 61000 })).accepted, false);
  assert.equal((await call("fix", { fix: fix + 120000 })).accepted, false);
  assert.equal((await call("fix", { fix })).accepted, true);
  assert.equal((await call("fix", { fix })).accepted, false);
  assert.equal((await call("results")).events.length, 1);
  const report = readFileSync("supabase/results.sql", "utf8");
  assert.equal((await db.query(report)).rows[0].receipts, 1);
  assert.equal((await call("stop")).state, "stopped");
  assert.equal((await call("fix", { fix: Date.now() })).state, "stopped");
  for (const assignment of [
    "last_seen=now()-interval '91 seconds'",
    "started=now()-interval '31 minutes'",
  ]) {
    await db.exec(
      "update fieldtest.runs set stopped=null,last_seen=now(),started=now()",
    );
    await db.exec("update fieldtest.runs set " + assignment);
    assert.equal((await call("fix", { fix: Date.now() })).state, "expired");
    assert.equal((await call("results")).events.length, 1);
  }
  await db.exec("update fieldtest.runs set started=now()-interval '8 days'");
  assert.equal((await call("results")).error, "missing");
  await db.exec(sql.split("$job$")[1]);
  assert.equal((await db.query("select * from fieldtest.runs")).rows.length, 0);
  await db.close();
});
test("Invitation, origin, identifier and payload allowlist", async () => {
  const invite = crypto.randomUUID();
  let last;
  const serve = handler("https://test.invalid", invite, async (a) => {
    last = a;
    return {};
  });
  const send = (data, origin = "https://test.invalid") =>
    serve(
      new Request("https://example.invalid", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
    );
  assert.equal((await send({ action: "start" })).status, 403);
  assert.equal(
    (await send({ action: "check", code: invite }, "https://other.invalid"))
      .status,
    403,
  );
  assert.equal((await send({ action: "results", id: "bad" })).status, 400);
  const req = {
    action: "fix",
    id: crypto.randomUUID(),
    fix: Date.now(),
    accuracy: 10,
    callbacks: 1,
    repeats: 0,
    hidden: false,
    intervals: [],
  };
  assert.equal(
    (await send({ ...req, latitude: "fake", longitude: "fake" })).status,
    200,
  );
  assert.ok(!JSON.stringify(last).includes("fake"));
});
test("Freshness includes leading and trailing silence and excludes delayed delivery", () => {
  assert.deepEqual(
    metrics(0, 120000, [
      { fix: 0, received: 10000 },
      { fix: 30000, received: 30000 },
    ]),
    { fresh: (100 * 80000) / 120000, gap: 90 },
  );
  assert.deepEqual(metrics(0, 900000, []), { fresh: 0, gap: 900 });
});
