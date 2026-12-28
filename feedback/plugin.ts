import type { Plugin } from "vite";
import { catalogue, inbox, inboxPath, validate } from "./inbox.ts";

export function routeReports(folder = inboxPath): Plugin {
  return {
    name: "cholo-local-reports",
    apply: "serve",
    configureServer(server) {
      const lookup = catalogue(server.config.root);
      const queue = inbox(folder);
      const purge = () => {
        try {
          queue.list();
        } catch {
          server.config.logger.warn("Local report inbox unavailable.");
        }
      };
      purge();
      const timer = setInterval(purge, 3600000).unref();
      server.httpServer?.once("close", () => clearInterval(timer));
      server.middlewares.use("/api/route-reports", async (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        const finish = (status: number, id?: string) => {
          res.writeHead(status, { "Content-Type": "application/json" });
          res.end(JSON.stringify(id ? { id } : {}));
        };
        if (req.method !== "POST") return finish(405);
        const host = req.headers.host ?? "";
        if (
          !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
            req.socket.remoteAddress ?? "",
          ) ||
          !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
          req.headers.origin !== "http://" + host
        )
          return finish(403);
        if (req.headers["content-type"] !== "application/json")
          return finish(415);
        try {
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 4096) return finish(413);
            chunks.push(chunk);
          }
          let input: unknown;
          try {
            input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            return finish(400);
          }
          const report = validate(input, lookup);
          if (!report) return finish(400);
          const status = queue.submit(report);
          finish(status, status < 300 ? report.id : undefined);
        } catch {
          finish(503);
        }
      });
    },
  };
}
