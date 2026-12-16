import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { draftSheetUpdates } from "./character-draft.ts";
import { ensureCharacter } from "./parse.ts";
import { sameSkill, skillLabel } from "./skills.ts";
import { applyFormulaVitals, sealBatch1Vitals } from "./vitals.ts";
import {
  assignmentFits,
  applyHpDamage,
  baseBodyValue,
  commitHpMigration,
  clampLiveHp,
  HP_MIGRATION_VERSION,
  ORDINARY_POOL,
  partMaxFromBody,
  poolTotal,
  previewHpMigration,
  SORCERER_POOL,
  suggestMigratedCurrent,
  totalHpFromBody,
} from "./hp-rules.ts";
import type { Character } from "./types.ts";

const TABLE = [
  [1, 7, 3, 3, 2, 3],
  [2, 8, 3, 4, 3, 4],
  [3, 9, 3, 5, 4, 4],
  [4, 10, 3, 6, 4, 5],
  [5, 11, 3, 7, 5, 5],
  [6, 12, 3, 8, 5, 6],
  [7, 13, 3, 9, 6, 6],
  [8, 14, 3, 10, 6, 7],
  [9, 15, 3, 11, 7, 7],
  [10, 16, 3, 12, 7, 8],
] as const;

function card(attrs: Record<string, number>, extra: Partial<Character> = {}): Character {
  return {
    tabId: "t",
    name: "測試",
    attributes: Object.entries(attrs).map(([skillName, value]) => ({
      name: skillName,
      value,
      skillName,
      skillValue: value,
      specialties: [],
    })),
    hp: { current: 1, max: 1, label: "生命" },
    energy: { current: 1, max: 1, label: "能量" },
    stress: { current: 0, max: 1, label: "壓力" },
    ...extra,
  } as Character;
}

describe("batch 1 hp", () => {
  it("matches the confirmed table for body 1 through 10", () => {
    for (const [body, total, head, torso, hand, foot] of TABLE) {
      assert.equal(totalHpFromBody(body), total);
      assert.deepEqual(partMaxFromBody(body), {
        head,
        torso,
        lhand: hand,
        rhand: hand,
        lfoot: foot,
        rfoot: foot,
      });
      const next = sealBatch1Vitals(card({ 體術: body, 靈巧: 1, 感知: 1, 精神: 1 }));
      assert.equal(next.hp.max, total);
      assert.equal(next.hp.current, total);
      assert.deepEqual(next.parts, partMaxFromBody(body));
      assert.notEqual((next.parts?.head ?? 0) + (next.parts?.torso ?? 0) + (next.parts?.lhand ?? 0) + (next.parts?.rhand ?? 0) + (next.parts?.lfoot ?? 0) + (next.parts?.rfoot ?? 0), total);
    }
    assert.equal(totalHpFromBody(0), 6);
    assert.deepEqual(partMaxFromBody(0), { head: 3, torso: 2, lhand: 0, rhand: 0, lfoot: 0, rfoot: 0 });
    const body4 = partMaxFromBody(4);
    assert.equal(totalHpFromBody(4), 10);
    assert.deepEqual([body4.head, body4.torso, body4.lhand, body4.rhand, body4.lfoot, body4.rfoot], [3, 6, 4, 4, 5, 5]);
  });

  it("clamps an in-play card to the new caps without refilling", () => {
    const played = card({ 體術: 2, 靈巧: 2, 感知: 4, 精神: 3 }, {
      vitalsFormula: 2,
      hp: { current: 18, max: 18, label: "生命" },
      parts: { head: 3, torso: 3, lhand: 3, rhand: 3, lfoot: 3, rfoot: 3 },
    });
    const once = clampLiveHp(played);
    assert.equal(once.hp.max, 8);
    assert.equal(once.hp.current, 8);
    assert.deepEqual(once.parts, { head: 3, torso: 3, lhand: 3, rhand: 3, lfoot: 3, rfoot: 3 });
    const wounded = clampLiveHp(card({ 體術: 2, 靈巧: 2, 感知: 4, 精神: 3 }, {
      vitalsFormula: 2,
      hp: { current: 4, max: 6, label: "生命" },
      parts: { head: 1, torso: 1, lhand: 1, rhand: 1, lfoot: 0, rfoot: 0 },
    }));
    assert.equal(wounded.hp.max, 8);
    assert.equal(wounded.hp.current, 4);
    assert.deepEqual(wounded.parts, { head: 1, torso: 1, lhand: 1, rhand: 1, lfoot: 0, rfoot: 0 });
    assert.deepEqual(clampLiveHp(wounded).hp, wounded.hp);
    assert.deepEqual(clampLiveHp(wounded).parts, wounded.parts);
  });

  it("ignores armor, wounds, and trained skillValue", () => {
    const row = card({ 體術: 5, 靈巧: 2, 感知: 4, 精神: 3 }, {
      vitalsFormula: 3,
      armors: [{ name: "甲", armor: "8", req: "-4", law: "", slot: "body" }],
    });
    row.attributes[0]!.skillValue = 9;
    row.partMarks = { head: "crippled", torso: "ok", lhand: "ok", rhand: "ok", lfoot: "ok", rfoot: "ok" };
    assert.equal(baseBodyValue(row), 5);
    const next = applyFormulaVitals(row);
    assert.equal(next.hp.max, 11);
    assert.equal(next.energy.max, 7);
    assert.equal(next.stress.max, 5);
  });

  it("keeps the old hp formula for unmarked cards", () => {
    const legacy = applyFormulaVitals(card({ 體術: 5, 靈巧: 2, 感知: 4, 精神: 3 }, { hp: { current: 4, max: 6, label: "生命" }, energy: { current: 7, max: 7, label: "能量" }, stress: { current: 2, max: 5, label: "壓力" } }));
    assert.equal(legacy.vitalsFormula, 2);
    assert.equal(legacy.hp.max, 6);
    assert.equal(legacy.hp.current, 4);
    assert.equal(legacy.energy.max, 7);
    assert.equal(legacy.energy.current, 7);
    assert.equal(legacy.stress.max, 5);
    assert.equal(legacy.stress.current, 2);
  });

  it("does not change energy or stress when sealing the new hp rule", () => {
    const source = card({ 體術: 5, 靈巧: 2, 感知: 4, 精神: 3 }, {
      hp: { current: 2, max: 6, label: "生命" },
      energy: { current: 3, max: 7, label: "能量" },
      stress: { current: 4, max: 5, label: "壓力" },
    });
    const before = applyFormulaVitals(source);
    const after = sealBatch1Vitals(source);
    assert.equal(after.energy.max, before.energy.max);
    assert.equal(after.energy.current, before.energy.current);
    assert.equal(after.stress.max, before.stress.max);
    assert.equal(after.stress.current, before.stress.current);
    assert.equal(after.hp.max, 11);
    assert.equal(before.hp.max, 6);
  });

  it("does not transfer overflow or skip total hp on a zeroed part", () => {
    const caps = partMaxFromBody(3);
    const first = applyHpDamage({ current: 9, max: 9 }, caps, "lhand", 5);
    assert.equal(first.parts.lhand, 0);
    assert.equal(first.hp.current, 4);
    assert.equal(first.parts.torso, caps.torso);
    assert.equal(first.overflow, 1);
    assert.equal(first.dying, false);
    const second = applyHpDamage(first.hp, first.parts, "lhand", 2);
    assert.equal(second.parts.lhand, 0);
    assert.equal(second.hp.current, 2);
    assert.equal(second.parts.head, caps.head);
    const dead = applyHpDamage(second.hp, second.parts, "head", 2);
    assert.equal(dead.hp.current, 0);
    assert.equal(dead.dying, true);
    assert.equal(dead.parts.head, 1);
  });
});

describe("attribute arrays", () => {
  it("accepts any assignment of the ordinary and sorcerer pools", () => {
    assert.equal(poolTotal(false), 18);
    assert.equal(poolTotal(true), 15);
    assert.deepEqual([...ORDINARY_POOL], [5, 4, 3, 3, 2, 1]);
    assert.deepEqual([...SORCERER_POOL], [4, 3, 3, 2, 2, 1]);
    const ordinary = { 體術: 1, 靈巧: 2, 感知: 3, 社交: 3, 知識: 4, 精神: 5 };
    const flipped = { 體術: 5, 靈巧: 4, 感知: 3, 社交: 3, 知識: 2, 精神: 1 };
    assert.equal(assignmentFits(ordinary, false), true);
    assert.equal(assignmentFits(flipped, false), true);
    assert.equal(assignmentFits({ ...ordinary, 精神: 2 }, false), false);
    assert.equal(assignmentFits({ 體術: 5, 靈巧: 4, 感知: 3, 社交: 2, 知識: 2, 精神: 2 }, false), false);
    const sorcerer = { 體術: 1, 靈巧: 2, 感知: 2, 社交: 3, 知識: 3, 精神: 4 };
    assert.equal(assignmentFits(sorcerer, true), true);
    assert.equal(assignmentFits(sorcerer, false), false);
    const updates = draftSheetUpdates({
      sheetName: "a-01",
      name: "甲",
      gender: "",
      age: "",
      height: "",
      physique: "",
      origin: "",
      alignment: "",
      legality: "",
      occupation: "",
      affiliation: "",
      wealth: "",
      bio: "",
      traits: [],
      attributes: ["體術", "靈巧", "感知", "社交", "知識", "精神"],
      attributeScores: ordinary,
      bestSkills: [],
      worstSkill: "",
    });
    assert.equal(updates.find((item) => item.find === "ATTRIBUTES" && item.rowOffset === 1 && item.col === 3)?.value, 1);
    assert.equal(updates.find((item) => item.find === "ATTRIBUTES" && item.rowOffset === 11 && item.col === 3)?.value, 5);
  });
});

describe("skill rename", () => {
  it("shows the new name without rewriting stored training", () => {
    const stored = "防禦/承受";
    const bank = { [stored]: 2 };
    assert.equal(skillLabel(stored), "耐力/承受");
    assert.equal(skillLabel("防禦／承受"), "耐力/承受");
    assert.equal(sameSkill(stored, "耐力/承受"), true);
    assert.equal(bank[stored], 2);
    assert.equal(Object.keys(bank).join(","), stored);
    const old = ensureCharacter({
      tabId: "old",
      name: "舊",
      vitalsFormula: 2,
      specialties: [{ label: "專長1", value: stored }],
      hp: { current: 4, max: 6, label: "生命" },
      energy: { current: 3, max: 3, label: "能量" },
      stress: { current: 1, max: 4, label: "壓力" },
    });
    const created = ensureCharacter({
      tabId: "new",
      name: "新",
      vitalsFormula: 3,
      downed: false,
      specialties: [{ label: "專長1", value: "耐力/承受" }],
      hp: { current: 11, max: 11, label: "生命" },
    });
    assert.equal(old.vitalsFormula, 2);
    assert.equal(old.specialties[0]?.value, stored);
    assert.equal(old.hp.max, 6);
    assert.equal(created.vitalsFormula, 3);
    assert.equal(created.specialties[0]?.value, "耐力/承受");
    assert.equal(created.hp.max, 11);
  });
});

describe("migration preview", () => {
  it("suggests kept damage and does not mutate the card", () => {
    assert.equal(suggestMigratedCurrent(2, 6, 11), 7);
    assert.equal(suggestMigratedCurrent(6, 6, 11), 11);
    const source = card({ 體術: 5, 靈巧: 2, 感知: 4, 精神: 3 }, {
      vitalsFormula: 2,
      hp: { current: 2, max: 6, label: "生命" },
    });
    source.attributes[0]!.skillValue = 8;
    const before = JSON.stringify(source);
    const preview = previewHpMigration(source);
    assert.equal(JSON.stringify(source), before);
    assert.equal(preview.rules, "old");
    assert.equal(preview.oldMax, 6);
    assert.equal(preview.oldCurrent, 2);
    assert.equal(preview.newMax, 11);
    assert.equal(preview.suggestedCurrent, 7);
    assert.equal(preview.oldParts, null);
    assert.equal(preview.newPartMax.head, 3);
    assert.equal(preview.newPartMax.torso, 7);
    assert.equal(preview.newPartMax.lhand, 5);
    assert.equal(preview.newPartMax.lfoot, 5);
    assert.equal(preview.status, "wounded");
    assert.equal(preview.version, HP_MIGRATION_VERSION);
    assert.equal(preview.writable, false);
  });

  it("keeps zero and dead characters down, and flags bad data", () => {
    const zero = previewHpMigration(card({ 體術: 5 }, { hp: { current: 0, max: 8, label: "生命" } }));
    assert.equal(zero.status, "zero");
    assert.equal(zero.suggestedCurrent, 0);
    const dead = previewHpMigration(card({ 體術: 5 }, { hp: { current: 0, max: 8, label: "生命" } }), { dead: true });
    assert.equal(dead.status, "dead");
    assert.equal(dead.suggestedCurrent, 0);
    const anomaly = previewHpMigration(card({ 體術: 5 }, { hp: { current: 3, max: 0, label: "生命" } }));
    assert.equal(anomaly.status, "anomaly");
    assert.equal(anomaly.suggestedCurrent, null);
    const missing = previewHpMigration(card({ 體術: 5 }, { hp: undefined as never }));
    assert.equal(missing.status, "anomaly");
    const drop = previewHpMigration(card({ 體術: 5 }, { hp: { current: 1, max: 20, label: "生命" } }));
    assert.equal(drop.status, "gm-confirm");
    assert.equal(drop.suggestedCurrent, 0);
    const full = previewHpMigration(card({ 體術: 5 }, { hp: { current: 6, max: 6, label: "生命" } }));
    assert.equal(full.status, "full");
    assert.equal(full.suggestedCurrent, 11);
  });

  it("can commit a copy once and does not touch energy, stress, or missing parts", () => {
    const source = card({ 體術: 5, 靈巧: 2, 感知: 4, 精神: 3 }, {
      vitalsFormula: 2,
      hp: { current: 2, max: 6, label: "生命" },
      energy: { current: 3, max: 7, label: "能量" },
      stress: { current: 4, max: 5, label: "壓力" },
    });
    const before = JSON.stringify(source);
    const held = commitHpMigration(card({ 體術: 5 }, { hp: { current: 1, max: 20, label: "生命" } }));
    assert.equal(held.applied, false);
    const confirmed = commitHpMigration(held.character, { gmConfirmZero: true });
    assert.equal(confirmed.applied, true);
    assert.equal(confirmed.character.hp.current, 0);
    const again = commitHpMigration(confirmed.character, { gmConfirmZero: true });
    assert.equal(again.applied, false);
    assert.equal(again.character, confirmed.character);
    const moved = commitHpMigration(source);
    assert.equal(JSON.stringify(source), before);
    assert.equal(moved.applied, true);
    assert.equal(moved.character.hp.current, 7);
    assert.equal(moved.character.hp.max, 11);
    assert.equal(moved.character.energy.current, 3);
    assert.equal(moved.character.energy.max, 7);
    assert.equal(moved.character.stress.current, 4);
    assert.equal(moved.character.stress.max, 5);
    assert.equal(moved.character.parts, undefined);
    assert.equal(moved.character.hpMigration?.version, HP_MIGRATION_VERSION);
    const zero = commitHpMigration(card({ 體術: 5 }, { hp: { current: 0, max: 8, label: "生命" }, energy: { current: 1, max: 4, label: "能量" } }));
    assert.equal(zero.applied, true);
    assert.equal(zero.character.hp.current, 0);
    assert.equal(zero.character.energy.current, 1);
    const dead = commitHpMigration(card({ 體術: 5 }, { hp: { current: 0, max: 8, label: "生命" } }), { dead: true });
    assert.equal(dead.applied, false);
  });
});
