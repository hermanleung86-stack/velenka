import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_LOOKS,
  checkOnePartKeepsFace,
  checkRaiseKeepsClothes,
  checkRestore,
  checkSharedTopKeepsFace,
  layersFor,
  layerSrc,
  withPart,
} from "./layer-closet.ts";

test("換上衣時其他部位和臉都留著", () => {
  assert.equal(checkOnePartKeepsFace("a", DEFAULT_LOOKS.a), true);
  const next = withPart(DEFAULT_LOOKS.a, "hair", "long");
  const before = layersFor("a", DEFAULT_LOOKS.a);
  const after = layersFor("a", next);
  assert.equal(layerSrc(before, "face"), layerSrc(after, "face"));
  assert.equal(layerSrc(before, "top"), layerSrc(after, "top"));
  assert.notEqual(layerSrc(before, "hair"), layerSrc(after, "hair"));
});

test("兩個角色穿同一件上衣，臉不同", () => {
  const shared = { ...DEFAULT_LOOKS.a, top: "red" as const };
  assert.equal(checkSharedTopKeepsFace(shared), true);
  assert.equal(layerSrc(layersFor("a", shared), "sleeve"), layerSrc(layersFor("b", shared), "sleeve"));
});

test("舉手只換手臂和袖子", () => {
  assert.equal(checkRaiseKeepsClothes("b", DEFAULT_LOOKS.b), true);
  const standing = layersFor("a", DEFAULT_LOOKS.a);
  const raised = layersFor("a", { ...DEFAULT_LOOKS.a, pose: "raise" });
  assert.equal(layerSrc(standing, "face"), layerSrc(raised, "face"));
  assert.equal(layerSrc(standing, "hat"), layerSrc(raised, "hat"));
});

test("重新開啟後兩個角色的選擇都在", () => {
  const book = {
    a: { ...DEFAULT_LOOKS.a, hat: "cap" as const, pose: "raise" as const },
    b: { ...DEFAULT_LOOKS.b, top: "red" as const, hat: "" as const },
  };
  assert.equal(checkRestore(book), true);
});
