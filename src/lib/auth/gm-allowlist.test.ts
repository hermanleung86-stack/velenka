import assert from "node:assert/strict";
import test from "node:test";
import { configuredGmIds, isConfiguredGm } from "./gm-allowlist.ts";

test("missing GM list rejects everyone", () => {
  assert.deepEqual(configuredGmIds(""), []);
  assert.equal(isConfiguredGm("user-1", ""), false);
  assert.equal(isConfiguredGm("user-1", undefined), false);
});

test("only listed user ids are GM", () => {
  const raw = " gm-a , gm-b ";
  assert.deepEqual(configuredGmIds(raw), ["gm-a", "gm-b"]);
  assert.equal(isConfiguredGm("gm-b", raw), true);
  assert.equal(isConfiguredGm("visitor", raw), false);
  assert.equal(isConfiguredGm("", raw), false);
});
