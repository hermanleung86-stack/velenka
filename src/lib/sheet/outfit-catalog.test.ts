import assert from "node:assert/strict";
import test from "node:test";
import { combinationPlan, filterOutfits, plateScopes, posesFor, styleKey } from "./outfit-catalog.ts";

test("search does not invent images", () => {
  const found = filterOutfits("學院");
  assert.equal(found.length, 1);
  assert.equal(found[0]?.id, "academy");
  assert.equal(filterOutfits("沒有這件").length, 0);
});

test("one hundred characters do not prebuild ten thousand pictures", () => {
  const plan = combinationPlan(100, 100, 4);
  assert.equal(plan.possible, 40000);
  assert.equal(plan.prebuiltImages, 0);
});

test("秋澄 uses her pack before the shared closet", () => {
  assert.deepEqual(plateScopes({ tabId: "Amy-01", name: "秋澄" }), ["amy-01", "qiucheng", "shared"]);
  assert.deepEqual(posesFor("qiucheng-coat"), ["stand", "photo", "arms"]);
  assert.equal(styleKey("qiucheng", "qiucheng-coat", "stand"), "qiucheng:qiucheng-coat:stand");
});
