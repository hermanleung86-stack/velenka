import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  dailyPushSucceeded,
  hkDateKey,
  isDailyPushDue,
  msUntilNextEight,
  nextEightHkt,
} from "./daily-push.ts";

const DAY = 24 * 60 * 60 * 1000;

describe("daily sheet push clock", () => {
  it("schedules the next 08:00 Hong Kong time", () => {
    const evening = Date.UTC(2026, 8, 30, 10, 51);
    assert.equal(hkDateKey(evening), "2026-09-30");
    assert.equal(nextEightHkt(evening), Date.UTC(2026, 9, 1));
    assert.equal(isDailyPushDue(evening, ""), true);

    const before = Date.UTC(2026, 8, 30, 23, 0);
    assert.equal(hkDateKey(before), "2026-10-01");
    assert.equal(nextEightHkt(before), Date.UTC(2026, 9, 1));
    assert.equal(isDailyPushDue(before, ""), false);

    const exact = Date.UTC(2026, 9, 1);
    assert.equal(nextEightHkt(exact), exact);
    assert.equal(isDailyPushDue(exact, ""), true);
    assert.equal(isDailyPushDue(exact, "2026-10-01"), false);
    assert.equal(msUntilNextEight(exact), DAY);

    const justAfter = Date.UTC(2026, 9, 1, 0, 1);
    assert.equal(nextEightHkt(justAfter), Date.UTC(2026, 9, 2));
    assert.equal(msUntilNextEight(evening), Date.UTC(2026, 9, 1) - evening);
  });

  it("treats a no-op or a real write as done, and a webhook error as not done", () => {
    assert.equal(dailyPushSucceeded({ wrote: 0, skipped: true }), true);
    assert.equal(dailyPushSucceeded({ wrote: 2, skipped: false }), true);
    assert.equal(
      dailyPushSucceeded({ wrote: 0, skipped: false, error: "UNREACHABLE" }),
      false,
    );
    assert.equal(dailyPushSucceeded({ wrote: 0, skipped: false, error: "LOGIN" }), false);
  });
});
