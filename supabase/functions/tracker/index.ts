import { handler } from "./handler.ts";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
Deno.serve(
  handler(
    Deno.env.get("TEST_ORIGIN")!,
    Deno.env.get("TEST_INVITE")!,
    async (args) => {
      const response = await fetch(
        Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/field_run",
        {
          method: "POST",
          headers: {
            apikey: key,
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(args),
        },
      );
      if (!response.ok) throw Error("Unavailable");
      return response.json();
    },
  ),
);
