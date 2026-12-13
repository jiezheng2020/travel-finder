import { createContext, useContext } from "react";
import {
  clock,
  closesAt,
  DAY_NAMES,
  japanNow,
  nextOpen,
  opensText,
  WEEK,
  type OpenWhen,
} from "../hours";
import type { Place } from "../types";

/** The Open filter in use, so cards can say whether a place is open at the chosen time. */
export const OpenWhenContext = createContext<OpenWhen | null>(null);

/** "Open now" / "Opens 5pm" / "Opens Tue 11am" (or "Closed" without hours), or with a chosen time: "Open Fri 10am, till 11pm" / "Closed Fri 10am". */
export function OpenStatus({
  p,
  nowText = "Open now",
}: {
  p: Place;
  nowText?: string;
}) {
  const when = useContext(OpenWhenContext);
  if (when && when !== "now") {
    const c = closesAt(p.hours, when.day, when.min);
    if (c === undefined) return null;
    const today = new Date().getDay();
    const at = `${when.day === today ? "" : DAY_NAMES[when.day] + " "}${clock(when.min)}`;
    if (c === null) {
      const o = nextOpen(p.hours, when.day, when.min);
      return (
        <span className="closed">
          Closed {at}
          {o !== undefined ? `, ${opensText(o, when.day).toLowerCase()}` : ""}
        </span>
      );
    }
    const allDay = c - when.min >= WEEK - 1;
    return (
      <span className="open">
        Open {at}
        {allDay ? ", 24 hours" : `, till ${clock(c % 1440)}`}
      </span>
    );
  }
  if (p.openNow === undefined) return null;
  if (p.openNow) return <span className="open">{nowText}</span>;
  // Closed: say when it opens next, from the usual weekly hours (Japan time).
  const now = japanNow();
  const o =
    closesAt(p.hours, now.day, now.min) === null
      ? nextOpen(p.hours, now.day, now.min)
      : undefined;
  return (
    <span className="closed">
      {o !== undefined ? opensText(o, now.day) : "Closed"}
    </span>
  );
}
