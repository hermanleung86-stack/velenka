import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Character } from "./types.ts";
import { applyRest, applyStressBreak, sheetRestBaseline } from "./parse.ts";
import { breakPenaltyFor, recoverStressDrop } from "./stress-break.ts";

function char(): Character {
  return {
    tabId: "Waffle-01",
    title: "",
    name: "窩夫",
    tags: [],
    age: "",
    gender: "",
    physique: "",
    height: "",
    occupation: "學生",
    traits: [],
    affiliation: "",
    origin: "",
    alignment: "",
    legality: "",
    wealth: "",
    bio: "",
    followers: "",
    specialties: [],
    weakness: null,
    hp: { current: 6, max: 6, label: "生命" },
    energy: { current: 3, max: 5, label: "能量" },
    stress: { current: 4, max: 4, label: "壓力" },
    leadership: { current: 0, max: 0, label: "領導" },
    knowledge: { current: 0, max: 0, label: "知識點" },
    armor: 0,
    jump: 1,
    initiative: 0,
    attributes: [],
    weapons: [
      { name: "拳脚", range: "0", damage: "1d2", maxDamage: "1", req: "0", law: "合法" },
      { name: "短刀", range: "0", damage: "1d4", maxDamage: "4", req: "0", law: "非法" },
    ],
    armors: [],
    elementProficiency: 0,
    elementIcon: "",
    elementName: "",
    personality: [],
    cantrips: [],
    spells: [],
    items: ["學生證", "手電筒"],
    classTraits: [],
    subordinates: [],
    relationships: [],
    quickActions: [],
    reactions: [],
    socialActions: [],
    sessionLogs: [],
    portrait: null,
  };
}

describe("stress break", () => {
  it("lowers max stress, raises energy, and records an effect", () => {
    const next = applyStressBreak(char(), "combat");
    assert.equal(next.stress.max, 3);
    assert.equal(next.stress.current, 0);
    assert.equal(next.energy.max, 6);
    assert.ok(next.stressBreaks?.log[0]);
    const kind = next.stressBreaks!.log[0]!.kind;
    if (kind === "hp") assert.equal(next.hp.current, 5);
    if (kind === "energy") assert.equal(next.energy.current, 3);
    if (kind === "blur") {
      assert.equal(breakPenaltyFor("觀察/聆聽", next.stressBreaks), -2);
      assert.equal(breakPenaltyFor("近戰格鬥", next.stressBreaks), 0);
    }
    if (kind === "drop-weapon") {
      assert.equal(next.weapons.some((w) => w.name === "短刀"), false);
      assert.equal(next.weapons.some((w) => w.name === "拳脚"), true);
      const drop = next.stressBreaks!.drops[0]!;
      const back = recoverStressDrop(next, drop.id);
      assert.ok(back.weapons.some((w) => w.name === "短刀"));
    }
    if (kind === "drop-item") {
      assert.equal(next.items.includes("手電筒"), false);
      assert.equal(next.items.includes("學生證"), true);
    }
  });

  it("spends temporary stress before the normal drop", () => {
    const next = applyStressBreak(
      {
        ...char(),
        stress: { current: 6, max: 6, label: "壓力" },
        stressTemp: 2,
      },
      "calm",
    );
    assert.equal(next.stress.max, 3);
    assert.equal(next.stress.current, 0);
    assert.equal(next.stressTemp, 0);
  });

  it("never drops weapons outside combat", () => {
    for (let i = 0; i < 40; i++) {
      const next = applyStressBreak(char(), "calm");
      const kind = next.stressBreaks?.log[0]?.kind;
      assert.notEqual(kind, "drop-weapon");
      assert.ok(next.weapons.some((w) => w.name === "短刀"));
    }
  });

  it("counts 危機感知 as 危險/預感", () => {
    const breaks = {
      log: [],
      drops: [],
      blur: 0,
      patience: 0,
      shake: 0,
      mind: 1,
      flee: 0,
      weak: 0,
      burst: 0,
    };
    assert.equal(breakPenaltyFor("危險/感知", breaks), -2);
    assert.equal(breakPenaltyFor("危機感知", breaks), -2);
    assert.equal(breakPenaltyFor("危險/預感", breaks), -2);
    assert.equal(breakPenaltyFor("近戰格鬥", breaks), 0);
  });
});

describe("rest maxima", () => {
  it("returns the sheet max, not the current session max", () => {
    const drifted = {
      ...char(),
      nativeStressMax: 4,
      nativeEnergyMax: 6,
      stress: { current: 0, max: 2, label: "壓力" },
      energy: { current: 8, max: 8, label: "能量" },
    };
    const rest = sheetRestBaseline(drifted);
    assert.equal(rest.stressMax, 4);
    assert.equal(rest.energyMax, 6);
    const next = applyRest(drifted, rest);
    assert.equal(next.stress.max, 4);
    assert.equal(next.stress.current, 0);
    assert.equal(next.energy.max, 6);
    assert.equal(next.energy.current, 6);
    assert.equal(next.nativeStressMax, 4);
    assert.equal(next.nativeEnergyMax, 6);
  });

  it("drops a spirit bonus and a break back to the sheet max", () => {
    const boosted = {
      ...char(),
      nativeStressMax: 4,
      nativeEnergyMax: 5,
      stressTemp: 4,
      stress: { current: 8, max: 8, label: "壓力" },
    };
    const rested = applyRest(boosted, sheetRestBaseline(boosted));
    assert.equal(rested.stress.max, 4);
    assert.equal(rested.stressTemp, 0);
    assert.equal(rested.energy.max, 5);

    const broken = applyStressBreak({
      ...char(),
      nativeStressMax: 4,
      nativeEnergyMax: 5,
    });
    assert.equal(broken.stress.max, 3);
    assert.equal(broken.energy.max, 6);
    const again = applyRest(broken, sheetRestBaseline(broken));
    assert.equal(again.stress.max, 4);
    assert.equal(again.energy.max, 5);
    assert.equal(again.stressBreaks?.log.length ?? 0, 0);
  });
});
