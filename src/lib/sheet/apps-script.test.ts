import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APPS_SCRIPT_REV, APPS_SCRIPT_SOURCE } from "./apps-script.ts";

describe("apps script batch 1 compatibility", () => {
  it("keeps the old rank path and accepts explicit scores without a live deploy", () => {
    assert.equal(APPS_SCRIPT_REV, "batch1-attrs-1");
    assert.match(APPS_SCRIPT_SOURCE, /var VELENKA_SCRIPT_REV = "batch1-attrs-1"/);
    assert.match(APPS_SCRIPT_SOURCE, /rev: VELENKA_SCRIPT_REV/);
    assert.match(APPS_SCRIPT_SOURCE, /\[5, 4, 3\]/);
    assert.match(APPS_SCRIPT_SOURCE, /attributeScores/);
    assert.match(APPS_SCRIPT_SOURCE, /tuneAttributes_\(copy, body\.attributes \|\| \[\], body\.attributeScores \|\| null\)/);
    assert.doesNotMatch(APPS_SCRIPT_SOURCE, /script\.google\.com\/macros\/s\//);
  });
});
