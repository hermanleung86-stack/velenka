import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureCharacter } from "./parse.ts";
import { partMaxFromBody } from "./hp-rules.ts";
import {
  CHECK_BAND_LABEL,
  attackGrade,
  checkTotal,
  dodgeGrade,
  highestTraining,
  keptDie,
  nonCombatBand,
  opposedSources,
} from "./checks.ts";
import {
  applyDyingRoll,
  beginTurn,
  commitFight,
  coverPressure,
  gearAction,
  previewFight,
  rangePressure,
  spendMovement,
  stableCheck,
  testFighter,
  type FightInput,
  type TestFighter,
} from "./combat.ts";

function fight(patch: Partial<FightInput> = {}, fighterPatch?: (row: TestFighter) => void): FightInput {
  const fighter = testFighter();
  fighterPatch?.(fighter);
  const target = testFighter();
  target.name = "木樁";
  target.gear = {
    ...target.gear!,
    shield: null,
    armor: target.gear!.armor ? { ...target.gear!.armor, groups: { head: 0, torso: 4, hands: 0, feet: 0 }, durability: 10 } : null,
  };
  return {
    id: "hit-1",
    side: "player-attack",
    defense: "dodge",
    weaponId: "dagger",
    dualWield: false,
    distance: 0,
    reachable: true,
    engaged: false,
    cover: "none",
    advantage: 0,
    disadvantage: 0,
    attribute: 4,
    origin: 0,
    trainings: [1, 3],
    skillAttr: "body",
    dc: 10,
    swings: [{ die: 12, part: "torso", called: false }],
    fighter,
    target: { hp: target.hp, parts: target.parts, armor: target.gear },
    ...patch,
  };
}

describe("checks", () => {
  it("cancels advantage against disadvantage and keeps only the highest training", () => {
    assert.equal(opposedSources(2, 2).mode, "normal");
    assert.equal(opposedSources(2, 1).mode, "advantage");
    assert.equal(opposedSources(0, 1).mode, "disadvantage");
    assert.equal(keptDie("advantage", 4, 18), 18);
    assert.equal(keptDie("disadvantage", 4, 18), 4);
    assert.equal(highestTraining([1, 3, 2]), 3);
    const rolled = checkTotal({ die: 10, attribute: 4, origin: 1, trainings: [1, 3], conditions: [{ source: "護甲／盾 Temp", value: -1 }], situation: [] });
    assert.equal(rolled.training, 3);
    assert.equal(rolled.total, 17);
    assert.equal(rolled.lines.some((row) => row.source === "Experience"), false);
    assert.equal(nonCombatBand(20, 15), "excellent");
    assert.equal(CHECK_BAND_LABEL[nonCombatBand(15, 15)], "成功");
    assert.equal(nonCombatBand(12, 15), "mild");
    assert.equal(nonCombatBand(10, 15), "severe");
  });

  it("does not stack a natural result with hit quality", () => {
    assert.equal(attackGrade(20, 30, 10).bonus, 2);
    assert.equal(attackGrade(20, 30, 10).hit, true);
    assert.equal(attackGrade(15, 15, 10).bonus, 1);
    assert.equal(attackGrade(10, 10, 10).bonus, 0);
    assert.equal(attackGrade(1, 20, 10).hit, false);
    assert.equal(dodgeGrade(20, 5, 15).dodged, true);
    assert.equal(dodgeGrade(1, 1, 10).bonus, 2);
    assert.equal(dodgeGrade(8, 8, 15).bonus, 1);
    assert.equal(dodgeGrade(12, 12, 15).bonus, 0);
  });
});

describe("combat resolution", () => {
  it("resolves range, cover, multiple attacks, armor, and a zeroed part", () => {
    assert.equal(rangePressure({ zone: "0", kind: "melee", distance: 2, reachable: true, engaged: false }).ok, false);
    assert.equal(rangePressure({ zone: "0-2", kind: "ranged", distance: 3, reachable: true, engaged: false }).disadvantage, 1);
    assert.equal(rangePressure({ zone: "0", kind: "melee", distance: 1, reachable: false, engaged: false }).ok, false);
    assert.equal(rangePressure({ zone: "0-2", kind: "ranged", distance: 0, reachable: true, engaged: true }).disadvantage, 1);
    assert.equal(rangePressure({ zone: "0-2", kind: "ranged", distance: 1, reachable: true, engaged: true }).flat, -2);
    const minimum = rangePressure({ zone: "1-3", kind: "ranged", distance: 0, reachable: true, engaged: false });
    assert.equal(minimum.ok, true);
    assert.equal(minimum.flat, 0);
    assert.match(minimum.notes.join(""), /尚未確認/);
    assert.equal(coverPressure("full").ok, false);
    assert.equal(coverPressure("heavy").flat, -4);
    const covered = previewFight(fight({ cover: "partial", swings: [{ die: 6, part: "torso", called: false }] }));
    assert.equal(covered.ok, true);
    assert.match(covered.grades[0] ?? "", /掩體 -2/);
    const smg = fight({
      weaponId: "smg",
      skillAttr: "dex",
      swings: [
        { die: 18, part: "torso", called: false },
        { die: 3, part: "head", called: false },
        { die: 16, part: "lhand", called: true },
      ],
    });
    smg.fighter.gear!.hands[0]!.templateId = "smg";
    const burst = previewFight(smg);
    assert.equal(burst.ok, true);
    assert.equal(burst.grades.length, 3);
    assert.equal(burst.gear?.hands[0]?.durability, 9);
    const soaked = previewFight(fight({ swings: [{ die: 15, part: "torso", called: false }] }));
    assert.equal(soaked.targetHp.current, soaked.targetHp.max);
    assert.equal(soaked.targetParts.torso, partMaxFromBody(5).torso);
    assert.equal(soaked.gear?.hands[0]?.durability, 9);
    const pierced = fight();
    pierced.target.armor!.armor!.groups.torso = 1;
    pierced.fighter.gear!.hands[0]!.templateId = "spear";
    const opened = previewFight(pierced);
    assert.equal(opened.strikes[0]?.pierce, 1);
    assert.equal(opened.strikes[0]?.effectiveAp, 0);
    assert.equal(opened.targetHp.current, opened.targetHp.max - 2);
    const emptyHand = fight({ swings: [{ die: 15, part: "lhand", called: false }] });
    emptyHand.target.parts = { ...emptyHand.target.parts, lhand: 0 };
    emptyHand.target.hp = { current: 4, max: 11 };
    const still = previewFight(emptyHand);
    assert.equal(still.targetParts.lhand, 0);
    assert.equal(still.targetHp.current, 2);
    const dropped = fight({ swings: [{ die: 19, part: "torso", called: false }] });
    dropped.target.hp = { current: 2, max: 11 };
    dropped.target.armor!.armor!.durability = 0;
    const dying = previewFight(dropped);
    assert.equal(dying.targetHp.current, 0);
  });

  it("keeps dodge and block exclusive and absorbs with the shield before armor", () => {
    const fighter = testFighter();
    const incoming = fight({ side: "incoming", defense: "block", id: "block-1" }, (row) => {
      row.hp = fighter.hp;
    });
    incoming.fighter = fighter;
    incoming.target.armor = fighter.gear;
    const blocked = previewFight({ ...incoming, swings: [{ die: 2, part: "torso", called: false }] });
    assert.equal(blocked.ok, true);
    assert.equal(blocked.hp.current, fighter.hp.current);
    assert.equal(blocked.gear?.shield?.durability, 3);
    assert.equal(blocked.gear?.armor?.durability, 10);
    assert.equal(blocked.turn.reaction, true);
    assert.equal(blocked.turn.main, false);
    const again = previewFight({ ...incoming, fighter: { ...fighter, turn: blocked.turn }, id: "block-2" });
    assert.equal(again.ok, false);
    const thin = structuredClone(fighter);
    thin.gear!.shield!.durability = 2;
    const partial = previewFight({
      ...incoming,
      fighter: thin,
      id: "block-3",
      swings: [{ die: 4, part: "head", called: false }],
      weaponId: "blade",
    });
    assert.equal(partial.ok, true);
    assert.equal(partial.strikes[0]?.shield, 2);
    assert.equal(partial.strikes[0]?.actual, 1);
    assert.equal(partial.gear?.shield?.durability, 0);
    assert.equal(partial.hp.current, fighter.hp.current - 1);
    const dodge = previewFight({ ...incoming, defense: "dodge", id: "dodge-1", swings: [{ die: 20, part: "torso", called: false }] });
    assert.equal(dodge.hp.current, fighter.hp.current);
    assert.equal(dodge.turn.reaction, false);
  });

  it("commits once, leaves energy and legacy gear alone, and tracks dying without deleting the card", () => {
    const input = fight({ id: "once" });
    input.target.armor!.armor!.durability = 0;
    input.target.hp = { current: 1, max: 11 };
    const preview = previewFight(input);
    const beforeEnergy = input.fighter.energy.current;
    const beforeStress = input.fighter.stress.current;
    const first = commitFight(input.fighter, preview);
    const second = commitFight(first.fighter, preview);
    assert.equal(first.applied, true);
    assert.equal(second.applied, false);
    assert.equal(second.fighter.hp.current, first.fighter.hp.current);
    assert.equal(second.targetHp.current, first.targetHp.current);
    assert.equal(first.fighter.energy.current, beforeEnergy);
    assert.equal(first.fighter.stress.current, beforeStress);
    assert.equal(first.fighter.legacyWeapons[0]?.damage, "1d8");
    const hurt = testFighter();
    hurt.hp = { current: 1, max: 11 };
    hurt.gear!.armor!.durability = 0;
    hurt.gear!.shield = null;
    const fallen = previewFight({
      ...fight({ side: "incoming", defense: "dodge", id: "down", dc: 15, swings: [{ die: 2, part: "torso", called: false }] }),
      fighter: hurt,
    });
    assert.equal(fallen.hp.current, 0);
    assert.equal(fallen.dying.active, true);
    assert.equal(fallen.dying.failures, 0);
    assert.equal(fallen.dying.dead, false);
    const saved = commitFight(hurt, fallen).fighter;
    const roll = stableCheck(20, saved.enduranceSkill);
    assert.equal(roll.success, true);
    assert.equal(roll.lines.some((row) => row.source.startsWith("護甲／盾：")), false);
    assert.equal(stableCheck(1, saved.enduranceSkill).success, false);
    assert.equal(applyDyingRoll(saved.dying, true).successes, 1);
    const dead = applyDyingRoll(applyDyingRoll(applyDyingRoll(saved.dying, false), false), false);
    assert.equal(dead.dead, true);
    assert.equal(saved.name, "測試員");
    const moved = spendMovement(beginTurn(saved.turn));
    assert.equal(moved.ok, true);
    assert.equal(spendMovement(moved.turn).ok, false);
    assert.equal(gearAction(beginTurn(saved.turn), "large-shield").turn.main, true);
    assert.equal(gearAction(beginTurn(saved.turn), "small-shield").turn.bonus, true);
    const jammed = previewFight(fight({ dc: 5, swings: [{ die: 2, part: "torso", called: false }] }, (row) => {
      row.gear!.hands[0]!.durability = 5;
    }));
    assert.equal(jammed.ok, true);
    assert.equal(jammed.jam.length, 1);
    assert.equal(jammed.strikes[0]?.connected, true);
    assert.equal(jammed.gear?.hands[0]?.durability, 4);
    const dual = fight({
      dualWield: true,
      offhandId: "utility-knife",
      swings: [
        { die: 18, otherDie: 17, part: "torso", called: false },
        { die: 16, otherDie: 15, part: "head", called: false },
      ],
    });
    dual.fighter.gear!.hands.push({ ...dual.fighter.gear!.hands[0]!, id: "off", templateId: "utility-knife" });
    const bothHands = previewFight(dual);
    assert.equal(bothHands.ok, true);
    assert.equal(bothHands.lines.find((row) => row.source === "劣勢來源")?.value, 1);
    assert.equal(bothHands.gear?.hands[0]?.durability, 10);
    assert.equal(bothHands.grades.length, 2);
    const illegal = previewFight(fight({
      dualWield: true,
      weaponId: "smg",
      offhandId: "dagger",
      swings: [
        { die: 10, part: "torso", called: false },
        { die: 10, part: "head", called: false },
      ],
    }));
    assert.equal(illegal.ok, false);
    const cancelled = previewFight(fight({
      advantage: 1,
      distance: 1,
      swings: [{ die: 12, otherDie: 2, part: "torso", called: false }],
    }));
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.lines.find((row) => row.source === "抵消")?.value, 1);
    const grave = fight({ weaponId: "shotgun", skillAttr: "dex", swings: [{ die: 8, part: "lhand", called: false }] });
    grave.fighter.gear!.hands[0]!.templateId = "shotgun";
    grave.target.parts = { ...grave.target.parts, lhand: 1 };
    const wound = previewFight(grave);
    assert.equal(wound.trauma.length, 1);
    assert.equal(wound.targetParts.lhand, 0);
    assert.equal(wound.disabled.includes("lhand"), true);
  });

  it("reads a new gear loadout on a card without inventing one for old cards", () => {
    const old = ensureCharacter({ tabId: "old", name: "舊", weapons: [{ name: "舊槍", damage: "1d8", range: "", maxDamage: "", req: "", law: "" }], hp: { current: 6, max: 6, label: "生命" }, energy: { current: 5, max: 5, label: "能量" }, stress: { current: 0, max: 4, label: "壓力" } });
    assert.equal(old.gear, undefined);
    assert.equal(old.weapons[0]?.damage, "1d8");
    const sample = testFighter();
    const next = ensureCharacter({ ...sample, tabId: "test", hp: { ...sample.hp, label: "生命" }, energy: { ...sample.energy, label: "能量" }, stress: { ...sample.stress, label: "壓力" } });
    assert.equal(next.gear?.model, "v6-playtest");
    assert.equal(next.energy.max, 7);
  });
});
