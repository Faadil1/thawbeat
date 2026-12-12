// Feed state classification. Mirrors relay/relay.py so the page and the relay agree.

export type FeedState =
  | "FROZEN_SCHEDULED_CLOSURE"
  | "FROZEN_CORPORATE_ACTION"
  | "STALE_UNEXPECTED"
  | "LIVE"
  | "RPC_FAILURE";

export const STALE_AFTER_S = 30 * 60;

// NYSE full-day closures relevant to this season (ET calendar dates).
const HOLIDAYS = new Set(["2026-11-26", "2026-12-25", "2027-01-01"]);

/** Wall-clock parts in America/New_York for a unix time. */
export function etParts(unix: number): { date: string; weekday: number; hours: number } {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(new Date(unix * 1000)).map((x) => [x.type, x.value]));
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday as string);
  return { date: `${p.year}-${p.month}-${p.day}`, weekday, hours: Number(p.hour) + Number(p.minute) / 60 };
}

/** Weekend closure Fri 16:00 ET -> Sun 20:00 ET, plus NYSE holidays. */
export function inScheduledClosure(nowUnix: number): boolean {
  const { date, weekday, hours } = etParts(nowUnix);
  if (HOLIDAYS.has(date)) return true;
  if (weekday === 4 && hours >= 16) return true;
  if (weekday === 5) return true;
  if (weekday === 6 && hours < 20) return true;
  return false;
}

export function classify(updatedAt: number, pendingMultiplierAt: bigint, nowUnix: number): { state: FeedState; age: number } {
  const age = nowUnix - updatedAt;
  if (age <= STALE_AFTER_S) return { state: "LIVE", age };
  if (pendingMultiplierAt !== 0n) return { state: "FROZEN_CORPORATE_ACTION", age };
  if (inScheduledClosure(nowUnix)) return { state: "FROZEN_SCHEDULED_CLOSURE", age };
  return { state: "STALE_UNEXPECTED", age };
}

/** Plain-language copy for each state. No jargon on the first line. */
export const STATE_COPY: Record<FeedState, { badge: string; line: string }> = {
  FROZEN_SCHEDULED_CLOSURE: {
    badge: "Frozen · market closed",
    line: "Wall Street is closed, so this price has stopped moving. It will wake up when trading resumes.",
  },
  FROZEN_CORPORATE_ACTION: {
    badge: "Paused · company event",
    line: "The issuer has paused this price for a company event (like a split or dividend). Not a normal weekend freeze.",
  },
  STALE_UNEXPECTED: {
    badge: "Stale · unexpected",
    line: "This price stopped updating while markets should be open. We don't run games on unexplained freezes.",
  },
  LIVE: {
    badge: "Live",
    line: "The market is open and the price is moving. Come back when it freezes.",
  },
  RPC_FAILURE: {
    badge: "Can't reach the feed",
    line: "We couldn't read the price feed right now. Nothing shown here is a guess; try again shortly.",
  },
};

/** Change from anchor to thaw in basis points, truncated toward zero (same as the contract). */
export function actualBps(anchor: bigint, thaw: bigint): number {
  return Number(((thaw - anchor) * 10_000n) / anchor);
}

/** Same scoring as FreezeGame.pointsFor. */
export function pointsFor(predictionBps: number, actual: number): { errorBps: number; points: number } {
  const errorBps = Math.abs(predictionBps - actual);
  return { errorBps, points: errorBps >= 1000 ? 0 : 1000 - errorBps };
}

export function formatAge(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m`;
}

export function formatBps(bps: number): string {
  const v = (bps / 100).toFixed(2);
  return `${bps > 0 ? "+" : bps < 0 ? "" : "±"}${v}%`;
}
