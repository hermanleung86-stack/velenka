import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyFormulaVitals, defaultPartBase, defaultPartRates, emptyMarks, markForPart, partCaps, partDebuff, partMaxes, setPartBase, setPartRates, statPartBonus, sumParts, bodySkillValue, guardSkillValue } from "./vitals.ts";
import type { Character } from "./types.ts";

function card(attrs: Record<string, number>, hp = 1, energy = 1, stress = 0): Character {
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
    hp: { current: hp, max: hp, label: "生命" },
    energy: { current: energy, max: energy, label: "能量" },
    stress: { current: stress, max: Math.max(stress, 1), label: "壓力" },
  } as unknown as Character;
}

describe("formula vitals", () => {
  it("uses 靈巧 感知 精神", () => {
    const next = applyFormulaVitals(card({ 靈巧: 2, 感知: 4, 精神: 3 }, 4, 6, 0));
    assert.equal(next.hp.max, 6);
    assert.equal(next.hp.current, 6);
    assert.equal(next.energy.max, 7);
    assert.equal(next.energy.current, 7);
    assert.equal(next.stress.max, 5);
    assert.equal(next.stress.current, 0);
    assert.equal(next.vitalsFormula, 2);
    assert.equal(next.nativeEnergyMax, 7);
    assert.equal(next.nativeStressMax, 5);
  });

  it("keeps a wounded current", () => {
    const hurt = card({ 靈巧: 2, 感知: 4, 精神: 3 }, 6, 7, 2);
    hurt.hp = { current: 2, max: 6, label: "生命" };
    const next = applyFormulaVitals(hurt);
    assert.equal(next.hp.current, 2);
    assert.equal(next.hp.max, 6);
  });
});

describe("body parts", () => {
  it("fills torso, then head, then limbs", () => {
    assert.deepEqual(partMaxes(6), { head: 1, torso: 1, lhand: 1, rhand: 1, lfoot: 1, rfoot: 1 });
    assert.deepEqual(partMaxes(7), { head: 1, torso: 2, lhand: 1, rhand: 1, lfoot: 1, rfoot: 1 });
    assert.deepEqual(partMaxes(5), { head: 1, torso: 1, lhand: 1, rhand: 1, lfoot: 1, rfoot: 0 });
    assert.equal(sumParts(partMaxes(8)), 8);
  });

  it("uses each part's own normal, torso first", () => {
    const base = defaultPartBase();
    base.torso = { normal: 3, yellow: 1 };
    base.head = { normal: 2, yellow: 0 };
    assert.deepEqual(partMaxes(4, base), { head: 1, torso: 3, lhand: 0, rhand: 0, lfoot: 0, rfoot: 0 });
    assert.equal(markForPart("torso", 1, 3, base), "hurt");
    assert.equal(markForPart("torso", 2, 3, base), "ok");
    assert.equal(markForPart("head", 1, 1, base), "ok");
    assert.equal(markForPart("torso", 0, 3, base), "crippled");
  });

  it("adds floored body and guard bonuses on top of each base", () => {
    const base = defaultPartBase();
    base.torso = { normal: 3, yellow: 2 };
    base.head = { normal: 1, yellow: 0 };
    const rates = { bodyPercent: 40, guardPercent: 50 };
    assert.equal(statPartBonus(5, 40), 2);
    assert.equal(statPartBonus(3, 50), 1);
    assert.deepEqual(partCaps(5, 3, base, rates), {
      head: 4,
      torso: 6,
      lhand: 4,
      rhand: 4,
      lfoot: 4,
      rfoot: 4,
    });
    assert.equal(markForPart("torso", 2, 6, base), "hurt");
    assert.equal(markForPart("torso", 0, 6, base), "crippled");
    assert.equal(markForPart("head", 2, 4, base), "ok");
  });

  it("reads 體術 and 防禦/承受", () => {
    setPartBase(defaultPartBase());
    setPartRates(defaultPartRates());
    const row = card({ 體術: 0 }, 1, 1, 0);
    row.attributes = [
      {
        name: "強悍",
        value: 4,
        skillName: "體術",
        skillValue: 5,
        specialties: ["近戰格鬥", "防禦/承受"],
      },
    ];
    assert.equal(bodySkillValue(row), 5);
    assert.equal(guardSkillValue(row), 5);
    row.specialties = [{ label: "專長1", value: "防禦/承受" }];
    assert.equal(guardSkillValue(row), 8);
  });
});

describe("part debuff", () => {
  it("keeps yellow wounds off the main stats", () => {
    const marks = emptyMarks();
    marks.head = "hurt";
    marks.torso = "hurt";
    marks.lhand = "hurt";
    marks.lfoot = "hurt";
    const row = partDebuff(marks);
    assert.equal(row.感知, 0);
    assert.equal(row.精神, 0);
    assert.equal(row.社交, 0);
    assert.equal(row.體術, 0);
    assert.equal(row.靈巧, 0);
    assert.equal(row.知識, 0);
    assert.equal(row.jump, 0);
    assert.equal(row.initiative, 0);
  });

  it("zeros jump when both feet are crippled", () => {
    const marks = emptyMarks();
    marks.lfoot = "crippled";
    marks.rfoot = "crippled";
    const row = partDebuff(marks);
    assert.equal(row.jumpZero, true);
    assert.equal(row.體術, -2);
    assert.equal(row.initiative, -2);
  });

  it("caps hand dexterity at -3", () => {
    const marks = emptyMarks();
    marks.lhand = "crippled";
    marks.rhand = "crippled";
    assert.equal(partDebuff(marks).靈巧, -3);
  });

  it("adds knowledge only when the head is crippled", () => {
    const marks = emptyMarks();
    marks.head = "crippled";
    const row = partDebuff(marks);
    assert.equal(row.感知, -2);
    assert.equal(row.精神, -2);
    assert.equal(row.社交, -2);
    assert.equal(row.知識, -1);
  });
});
