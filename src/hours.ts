import type { Place } from "./types";

/** Minutes in a week. Week minutes count from Sunday 00:00, as Google numbers days (0 = Sunday). */
export const WEEK = 7 * 1440;

/** "Open now", or open at a weekday and time (minutes after midnight, the place's own local time). */
export type OpenWhen = "now" | { day: number; min: number };

interface ApiPoint {
  day?: number;
  hour?: number;
  minute?: number;
}

/**
 * Google's regularOpeningHours.periods as a flat list of week minutes: open, close, open, close…
 * (flat because Firestore can't store nested arrays). close > open, and can pass the end of the week.
 */
export function toHours(
  periods?: { open?: ApiPoint; close?: ApiPoint }[],
): number[] | undefined {
  if (!periods?.length) return undefined;
  const at = (p: ApiPoint) =>
    (p.day ?? 0) * 1440 + (p.hour ?? 0) * 60 + (p.minute ?? 0);
  const out: number[] = [];
  for (const p of periods) {
    if (!p.open) continue;
    // Open with no close = open all the time.
    if (!p.close) return [0, WEEK];
    const o = at(p.open);
    let c = at(p.close);
    if (c <= o) c += WEEK;
    out.push(o, c);
  }
  return out.length ? out : undefined;
}

/** true / false from the stored hours, undefined when Google gave no hours. */
export function openAtTime(
  hours: number[] | undefined,
  day: number,
  min: number,
): boolean | undefined {
  const c = closesAt(hours, day, min);
  return c === undefined ? undefined : c !== null;
}

/** When the place next closes (minutes after that day's midnight, can pass 24h), null if closed then, undefined if no hours. */
export function closesAt(
  hours: number[] | undefined,
  day: number,
  min: number,
): number | null | undefined {
  if (!hours?.length) return undefined;
  const t = day * 1440 + min;
  for (let i = 0; i + 1 < hours.length; i += 2) {
    const o = hours[i];
    const c = hours[i + 1];
    if (o <= t && t < c) return c - day * 1440;
    if (o <= t + WEEK && t + WEEK < c) return c - WEEK - day * 1440;
  }
  return null;
}

/** Does the place pass the filter? Unknown hours never pass. */
export function isOpen(
  p: Place,
  when: OpenWhen,
  openIds?: Set<string>,
): boolean {
  if (when === "now") return openIds ? openIds.has(p.id) : p.openNow === true;
  return openAtTime(p.hours, when.day, when.min) === true;
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** 600 -> "10am", 1170 -> "7:30pm" */
export function clock(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`;
}

/** Short label: "Open now", "Open 10am" (today), "Open Sat 10am". */
export function openLabel(
  when: OpenWhen | null,
  today = new Date().getDay(),
): string {
  if (!when) return "Open…";
  if (when === "now") return "Open now";
  return `Open ${when.day === today ? "" : DAY_NAMES[when.day] + " "}${clock(when.min)}`;
}

/** For notes: "right now", "at 10am today", "at 10am on Sat". */
export function openPhrase(
  when: OpenWhen,
  today = new Date().getDay(),
): string {
  if (when === "now") return "right now";
  return `at ${clock(when.min)} ${when.day === today ? "today" : "on " + DAY_NAMES[when.day]}`;
}

/** The next time the place opens at or after day/min (week minute, 0..WEEK), or undefined without hours or if always open. */
export function nextOpen(
  hours: number[] | undefined,
  day: number,
  min: number,
): number | undefined {
  if (!hours?.length) return undefined;
  const t = day * 1440 + min;
  let best: number | undefined;
  for (let i = 0; i < hours.length; i += 2) {
    const o = hours[i] % WEEK;
    const wait = (o - t + WEEK) % WEEK;
    if (best === undefined || wait < best) best = wait;
  }
  return best === undefined ? undefined : (t + best) % WEEK;
}

/** Weekday and minutes in Japan right now; every place here is in Japan, whatever the phone's own time zone. */
export function japanNow(d = new Date()): { day: number; min: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    day: DAY_NAMES.indexOf(get("weekday")),
    min: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/** "Opens 5pm" (later that day), "Opens tomorrow 11am", "Opens Tue 11am". */
export function opensText(at: number, fromDay: number): string {
  const day = Math.floor(at / 1440);
  const ahead = (day - fromDay + 7) % 7;
  return `Opens ${ahead === 0 ? "" : ahead === 1 ? "tomorrow " : DAY_NAMES[day] + " "}${clock(at % 1440)}`;
}
