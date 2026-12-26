export function handler(
  origin: string,
  invite: string,
  rpc: (args: object) => Promise<unknown>,
) {
  return async (req: Request) => {
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
    };
    const reply = (data: unknown, status = 200) =>
      Response.json(data, { status, headers });
    if (
      !origin ||
      req.headers.get("origin") !== origin ||
      !invite ||
      invite.length < 24
    )
      return reply({}, 403);
    if (req.method === "OPTIONS") return new Response(null, { headers });
    if (
      req.method !== "POST" ||
      req.headers.get("content-type") !== "application/json"
    )
      return reply({}, 400);
    try {
      const raw = await req.text();
      if (raw.length > 1024) return reply({}, 413);
      const {
        action,
        id,
        code,
        platform,
        scenario,
        fix,
        accuracy,
        callbacks,
        repeats,
        intervals,
        hidden,
      } = JSON.parse(raw);
      let payload = {};
      if (action === "check" || action === "start") {
        if (code !== invite) return reply({}, 403);
        if (action === "check") return reply({ ok: true });
        if (
          !["Android Chrome", "iPhone Safari"].includes(platform) ||
          ![
            "Foreground",
            "Locked",
            "Background",
            "Weak signal",
            "Offline recovery",
            "Locked in transit",
            "Browser closed",
            "Manual stop",
          ].includes(scenario)
        )
          return reply({}, 400);
        payload = { platform, scenario };
      } else if (action === "fix") {
        if (
          !Number.isFinite(fix) ||
          !Number.isFinite(accuracy) ||
          accuracy < 0 ||
          !Number.isSafeInteger(callbacks) ||
          callbacks < 1 ||
          !Number.isSafeInteger(repeats) ||
          repeats < 0 ||
          !Array.isArray(intervals) ||
          intervals.length > 40 ||
          !intervals.every((n: unknown) => Number.isSafeInteger(n)) ||
          typeof hidden !== "boolean"
        )
          return reply({}, 400);
        payload = {
          fix,
          accuracy: Math.round(accuracy),
          callbacks,
          repeats,
          intervals,
          hidden,
        };
      } else if (!["stop", "results"].includes(action)) return reply({}, 400);
      const run_id = action === "start" ? crypto.randomUUID() : id;
      if (
        typeof run_id !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
          run_id,
        )
      )
        return reply({}, 400);
      const result = await rpc({ action, run_id, payload });
      return reply({ id: run_id, ...(result as object) });
    } catch {
      return reply({}, 503);
    }
  };
}
