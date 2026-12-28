import { useMemo, useState } from "react";
import { indexStops, suggest } from "./suggestions";
import { key, type Route } from "./search";

export function StopSearch({
  route,
  onPick,
}: {
  route: Route;
  onPick: (index: number) => void;
}) {
  const [text, setText] = useState("");
  const term = key(text);
  const index = useMemo(() => indexStops([route]), [route]);
  const matches = suggest(index, text).flatMap(({ name, close }) =>
    route.stops.flatMap((stop, i) =>
      stop.name === name ? [{ i, close }] : [],
    ),
  );
  function pick(i: number) {
    setText("");
    onPick(i);
  }
  return (
    <div className="stopSearch">
      <label>
        Search for a stop
        <input
          type="search"
          autoComplete="off"
          placeholder="Stop name on this route"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              matches.length === 1 &&
              !matches[0].close
            ) {
              event.currentTarget.blur();
              pick(matches[0].i);
            }
          }}
        />
      </label>
      {term && (
        <div className="stopMatches">
          {!matches.length && (
            <p role="status">
              No matching stop on this route. Try a shorter name or tap the map.
            </p>
          )}
          {matches.map(({ i, close }) => (
            <button key={i} onClick={() => pick(i)}>
              {i + 1} · {route.stops[i].name}
              {close && " · Similar spelling"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
