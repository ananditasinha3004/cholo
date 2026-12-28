import { inbox, inboxPath } from "./inbox.ts";
const queue = inbox(inboxPath);
const [action, reference] = process.argv.slice(2);
if (action) {
  if (!reference || (action !== "review" && action !== "delete"))
    throw Error(
      "Use npm run reports -- review <reference> or delete <reference>.",
    );
  queue.manage(action, reference);
}
const rows = queue.list();
if (!rows.length) console.log("No local route reports.");
for (const { created, reviewed, report } of rows)
  console.log(
    JSON.stringify(
      {
        received: new Date(created).toISOString(),
        status: reviewed ? "Reviewed" : "Open",
        ...report,
      },
      null,
      2,
    ),
  );
