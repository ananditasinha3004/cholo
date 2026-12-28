import { accessSync } from "node:fs";
import { createServer } from "node:http";
import postgres from "postgres";
import { catalogue, validate } from "./inbox.ts";
import { retentionDays } from "../src/search/issues.ts";

if (!process.env.DATABASE_URL) throw Error("Missing DATABASE_URL");
const sql = postgres(process.env.DATABASE_URL, {
  max: 3,
  idle_timeout: 10,
  connect_timeout: 15,
  ssl: "verify-full",
});
const origins = new Set([
  "https://kolkata-bus-phase1.onrender.com",
  "https://cholo.ananditaa.xyz",
]);
const lookup = catalogue(process.cwd(), "feedback/directions.json");
accessSync("feedback/directions.json");
const purge = () =>
  sql`delete from route_reports where created_at < now() - ${retentionDays} * interval '1 day'`;
await purge();
setInterval(
  () => purge().catch(() => console.warn("Cleanup failed")),
  3600000,
).unref();
createServer(async (req, res) => {
  const end = (status: number, id?: string) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(id ? JSON.stringify({ id }) : undefined);
  };
  if (req.url === "/healthz") return end(200);
  if (req.url !== "/api/route-reports") return end(404);
  const origin = req.headers.origin;
  res.setHeader("Vary", "Origin");
  if (!origin || !origins.has(origin)) return end(403);
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return end(204);
  if (req.method !== "POST") return end(405);
  if (req.headers["content-type"] !== "application/json") return end(415);
  try {
    let size = 0;
    const chunks = [];
    for await (const part of req) {
      size += part.length;
      if (size > 4096) return end(413);
      chunks.push(part);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return end(400);
    }
    const report = validate(input, lookup);
    if (!report) return end(400);
    const body = JSON.stringify(report);
    const status = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(81923)`;
      await tx`delete from route_reports where created_at < now() - ${retentionDays} * interval '1 day'`;
      const [prior] =
        await tx`select report = ${body}::text::jsonb as same from route_reports where id=${report.id}`;
      if (prior) return prior.same ? 200 : 409;
      const [rate] =
        await tx`select count(*) as n from route_reports where created_at > now()-interval '1 minute'`;
      if (Number(rate.n) >= 10) return 429;
      await tx`insert into route_reports(id,report) values(${report.id},${body}::text::jsonb)`;
      return 201;
    });
    end(status, status < 300 ? report.id : undefined);
  } catch {
    end(503);
  }
}).listen(Number(process.env.PORT || 3000), "0.0.0.0");
