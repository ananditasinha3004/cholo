import { useEffect, useRef, useState } from "react";
import {
  issues,
  needsStop,
  needsNote,
  noteLimit,
  retentionDays,
  type Issue,
} from "./issues";
import type { Route } from "./search";

export function RouteReport({
  route,
  gtfs,
  onClose,
}: {
  route: Route;
  gtfs: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [issue, setIssue] = useState<Issue | "">("");
  const [stop, setStop] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState("");
  const attempt = useRef({ body: "", id: "" });
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (receipt) dialog.current?.querySelector("button")?.focus();
  }, [receipt]);
  const stopRequired = !!issue && needsStop(issue);
  const noteRequired = !!issue && needsNote(issue);
  async function submit() {
    if (!issue || pending) return;
    if (noteRequired && !note.trim())
      return setError("Please describe the correction.");
    const fields = {
      source: gtfs ? "gtfs" : "osm",
      routeId: route.id,
      issue,
      stop: stop === "" ? null : Number(stop),
      note: note.trim(),
    };
    const body = JSON.stringify(fields);
    setPending(true);
    setError("");
    try {
      if (attempt.current.body !== body)
        attempt.current = { body, id: crypto.randomUUID() };
      const response = await fetch(
        import.meta.env.PROD
          ? "https://cholo-route-reports.onrender.com/api/route-reports"
          : "/api/route-reports",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fields, id: attempt.current.id }),
          signal: AbortSignal.timeout(import.meta.env.PROD ? 120000 : 10000),
          redirect: "error",
        },
      );
      if (response.status === 429)
        return setError("Too many reports. Wait a minute and try again.");
      if (response.status === 400)
        return setError(
          "Check the stop and details. If the route has changed, reopen it and try again.",
        );
      if (!response.ok || (await response.json()).id !== attempt.current.id)
        throw Error();
      setReceipt(attempt.current.id.slice(0, 8));
    } catch {
      setError(
        "Couldn’t confirm delivery. Check your connection and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      className="reportDialog"
      ref={dialog}
      aria-labelledby="reportHeading"
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
    >
      <h2 id="reportHeading">
        {receipt ? "Report saved" : "Report a route error"}
      </h2>
      <div className="reportRoute">
        <strong>{route.number}</strong>
        <span>
          {route.stops[0].name} → {route.stops.at(-1)!.name}
        </span>
      </div>
      {receipt ? (
        <>
          <p role="status">
            Reference {receipt} · Saved for review. The route is unchanged.
          </p>
          <button
            className="reportPrimary"
            onClick={() => dialog.current?.close()}
          >
            Done
          </button>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          onChange={() => setError("")}
        >
          <fieldset disabled={pending}>
            <label>
              What’s wrong?
              <select
                required
                value={issue}
                onChange={(e) => setIssue(e.target.value as Issue | "")}
              >
                <option value="">Choose an issue</option>
                {Object.entries(issues).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {issue === "missing" ? "Nearest listed stop" : "Affected stop"}
              {!stopRequired && " (optional)"}
              <select
                required={stopRequired}
                value={stop}
                onChange={(e) => setStop(e.target.value)}
              >
                <option value="">
                  {stopRequired ? "Choose a stop" : "No specific stop"}
                </option>
                {route.stops.map((s, i) => (
                  <option value={i} key={i}>
                    {i + 1} · {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Details{!noteRequired && " (optional)"}
              <textarea
                rows={3}
                maxLength={noteLimit}
                required={noteRequired}
                value={note}
                placeholder={
                  issue === "missing"
                    ? "Which stop is missing and where should it go?"
                    : "What should the route show instead?"
                }
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <div className="reportHint">
              <span>Leave out personal details and home addresses.</span>
              <span>
                {note.length}/{noteLimit}
              </span>
            </div>
            <p>
              {import.meta.env.PROD
                ? "Sent to Cholo for private review."
                : "Saved on this computer for local review."}{" "}
              Reports expire after {retentionDays} days. No GPS or contact
              details needed.
            </p>
            {pending && import.meta.env.PROD && (
              <p role="status">
                Sending your report. The first submission may take a minute.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="reportActions">
              <button type="button" onClick={() => dialog.current?.close()}>
                Cancel
              </button>
              <button className="reportPrimary" type="submit">
                {pending ? "Saving…" : "Submit report"}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
