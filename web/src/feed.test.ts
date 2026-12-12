import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, inScheduledClosure, actualBps, pointsFor } from "./feed.ts";

// Real NVDA anchor (round 2514) updatedAt: Fri 2026-12-11 21:10:28 UTC = 16:10 ET.
const ANCHOR_2514 = 1797023428;

test("Saturday morning is a scheduled closure", () => {
  const sat = 1797043921; // Sat 2026-12-12 02:52 UTC (live read)
  assert.equal(inScheduledClosure(sat), true);
  assert.equal(classify(ANCHOR_2514, 0n, sat).state, "FROZEN_SCHEDULED_CLOSURE");
});

test("pending corporate action wins over the weekend explanation", () => {
  assert.equal(classify(ANCHOR_2514, 1797100000n, 1797043921).state, "FROZEN_CORPORATE_ACTION");
});

test("weekday staleness is unexpected, fresh is live", () => {
  const wedNoonET = 1796662800; // Wed 2026-12-09 17:00 UTC = 12:00 ET
  assert.equal(inScheduledClosure(wedNoonET), false);
  assert.equal(classify(wedNoonET - 7200, 0n, wedNoonET).state, "STALE_UNEXPECTED");
  assert.equal(classify(wedNoonET - 60, 0n, wedNoonET).state, "LIVE");
});

test("observed thaw time Mon 01:00 UTC (Sun 20:00 ET) is outside the closure", () => {
  assert.equal(inScheduledClosure(1796605224), false); // real thaw round 2231
  assert.equal(inScheduledClosure(1796605224 - 3600), true); // one hour before
});

test("Christmas is a closure", () => {
  assert.equal(inScheduledClosure(1798207200), true); // Fri 2026-12-25 12:00 ET
});

test("replay numbers match the contract", () => {
  assert.equal(actualBps(13407948788n, 13699588251n), 217);
  assert.deepEqual(pointsFor(200, 217), { errorBps: 17, points: 983 });
  assert.deepEqual(pointsFor(-900, 217), { errorBps: 1117, points: 0 });
});
