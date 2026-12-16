import assert from "node:assert/strict";
import test from "node:test";
import { applyCoreRebuild, lockedIdentity, needsCoreRebuild, priorAttrLine, REBUILD_STEPS } from "./core-rebuild.ts";
import type { Character } from "./types.ts";

function oldCard(extra: Partial<Character> = {}): Character {
  return {
    tabId: "Eva-01",
    title: "",
    name: "葡撻",
    tags: ["初級術士"],
    age: "15",
    gender: "女",
    physique: "一般",
    height: "中等身高",
    occupation: "學生",
    traits: ["八卦"],
    affiliation: "學院",
    origin: "貴族",
    alignment: "善良",
    legality: "灰色地帶",
    wealth: "一般資產",
    bio: "舊背景",
    followers: "兩個跟班",
    specialties: [{ label: "專長1", value: "勢力/傳聞" }],
    weakness: { name: "殘酷/脅逼", effect: "-3" },
    hp: { current: 2, max: 6, label: "生命" },
    energy: { current: 1, max: 6, label: "能量" },
    stress: { current: 3, max: 4, label: "壓力" },
    leadership: { current: 1, max: 2, label: "領導" },
    knowledge: { current: 1, max: 3, label: "知識點" },
    armor: 2,
    jump: 1,
    initiative: 4,
    attributes: [
      { name: "健健康康", value: 2, skillName: "體術", skillValue: 2, specialties: ["近戰格鬥"] },
      { name: "動作靈敏", value: 2, skillName: "靈巧", skillValue: 2, specialties: ["閃避/反應"] },
      { name: "感官正常", value: 3, skillName: "感知", skillValue: 3, specialties: ["觀察/聆聽"] },
      { name: "八面玲瓏", value: 4, skillName: "社交", skillValue: 4, specialties: ["取悅/信任"] },
      { name: "略通一二", value: 2, skillName: "知識", skillValue: 2, specialties: ["分析/道理"] },
      { name: "心境平穩", value: 2, skillName: "精神", skillValue: 2, specialties: ["專注/抵抗"] },
    ],
    weapons: [{ name: "萬用刀", range: "0", damage: "1d4", maxDamage: "1", req: "", law: "" }],
    armors: [{ name: "無護甲", armor: "0", req: "0", law: "", slot: "body" }],
    elementProficiency: 4,
    elementIcon: "🌀",
    elementName: "幻",
    personality: [],
    cantrips: [{ name: "殘影", desc: "舊戲法" }],
    spells: [{ name: "顯影", desc: "舊術式", quick: false, quickEffect: "", expert: false, expertEffect: "" }],
    items: ["胡椒"],
    classTraits: [],
    subordinates: [],
    relationships: [],
    quickActions: [],
    reactions: [],
    socialActions: [],
    sessionLogs: [],
    portrait: "/api/character-portrait/Eva-01",
    citizenId: "a01-7127",
    vitalsFormula: 2,
    downed: true,
    stressTemp: 2,
    nameBlood: true,
    downtime: {
      intel: [],
      clues: [],
      cash: 12,
      blackMarketKnown: false,
      blackMarketAccess: false,
      secondaryElement: "",
      wounds: ["舊傷"],
      crafted: [],
      stories: [],
      journals: {},
      missionBits: {},
      titleUnlocked: [],
      titleWorn: [],
      skillBank: {},
      attrBank: {},
      bondBank: {},
      abilityRanks: {},
      rumor: 0,
      rumorKnown: false,
      storyUnlocked: false,
      look: { rev: 9, unlocked: [], blocked: [] },
    },
    ...extra,
  } as Character;
}

const answers = {
  scores: { 體術: 2, 靈巧: 2, 感知: 4, 社交: 3, 知識: 1, 精神: 3 },
  skill1: "觀察/聆聽",
  skill2: "取悅/信任",
  weak: "近戰格鬥",
  at: 10,
};

test("old sorcerer student must rebuild and keeps id, portrait, school, and spells", () => {
  const before = oldCard();
  assert.equal(needsCoreRebuild(before), true);
  assert.equal(lockedIdentity(before).series, "術士學生");
  assert.equal(lockedIdentity(before).caster, "是");
  assert.match(priorAttrLine(before), /體術 2/);
  const original = structuredClone(before);
  const next = applyCoreRebuild(before, answers);
  assert.deepEqual(before, original);
  for (const key of [
    "name", "gender", "age", "height", "physique", "origin", "alignment", "legality",
    "occupation", "affiliation", "wealth", "bio", "traits", "tags", "personality",
    "elementName", "elementIcon", "elementProficiency", "portrait", "sessionLogs",
  ] as const) assert.deepEqual(next[key], before[key], key);
  assert.equal(next.tabId, "Eva-01");
  assert.equal(next.portrait, before.portrait);
  assert.equal(next.elementName, "幻");
  assert.equal(next.spells[0]?.name, "顯影");
  assert.equal(next.cantrips[0]?.name, "殘影");
  assert.equal(next.citizenId, before.citizenId);
  assert.equal(next.followers, "兩個跟班");
  assert.equal(next.items[0], "胡椒");
  assert.equal(next.downtime?.cash, 12);
  assert.equal(next.downtime?.look?.rev, 9);
  assert.deepEqual(next.downtime?.wounds, []);
  assert.equal(next.coreRebuild, 1);
  assert.equal(needsCoreRebuild(next), false);
  assert.equal(next.vitalsFormula, 3);
  assert.equal(next.hp.max, 8);
  assert.equal(next.hp.current, 8);
  assert.equal(next.energy.max, 7);
  assert.equal(next.energy.current, 7);
  assert.equal(next.stress.current, 0);
  assert.equal(next.stress.max, 5);
  assert.equal(next.downed, false);
  assert.equal(next.nameBlood, false);
  assert.equal(next.stressTemp, 0);
  assert.equal(next.weapons.length, 0);
  assert.equal(next.armors.length, 0);
  assert.equal(next.gear?.model, "v6-playtest");
  assert.equal(next.parts?.head, 3);
  assert.ok((next.parts?.torso ?? 0) > 0);
  assert.equal(next.attributes.find((row) => row.skillName === "感知")?.value, 4);
  assert.equal(next.specialties[1]?.value, "取悅/信任");
  assert.equal(next.weakness?.name, "近戰格鬥");
  assert.equal(next.occupation, "學生");
  assert.equal(next.affiliation, before.affiliation);
  assert.throws(() => applyCoreRebuild(next, answers), /已經重整過/);
});

test("ordinary investigator uses the ordinary pool and cannot borrow the sorcerer pool", () => {
  const before = oldCard({
    tabId: "FF-02",
    occupation: "靈探",
    affiliation: "黑貓偵探社",
    tags: ["普通人"],
    elementName: "無",
    elementIcon: "",
    spells: [{ ...oldCard().spells[0]!, name: "階級特性 CLASS TRAITS" }],
    cantrips: [],
  });
  assert.equal(lockedIdentity(before).caster, "不是");
  assert.throws(() => applyCoreRebuild(before, answers), /5、4、3、3、2、1/);
  const next = applyCoreRebuild(before, {
    ...answers,
    scores: { 體術: 5, 靈巧: 4, 感知: 3, 社交: 3, 知識: 2, 精神: 1 },
  });
  assert.equal(next.hp.max, 11);
  assert.equal(next.energy.max, 6);
  assert.equal(next.occupation, "靈探");
  assert.equal(next.affiliation, "黑貓偵探社");
  assert.equal(next.tabId, "FF-02");
});

test("only combat choices are required and stale weaknesses cannot match strengths", () => {
  assert.deepEqual(REBUILD_STEPS, ["attrs", "skill1", "weak"]);
  const before = oldCard({ name: "", gender: "", height: "", age: "" });
  assert.equal(applyCoreRebuild(before, answers).name, "");
  assert.throws(() => applyCoreRebuild(before, { ...answers, weak: answers.skill2 }), /弱點/);
  assert.throws(() => applyCoreRebuild(before, { ...answers, skill2: answers.skill1 }), /強項/);
  assert.equal(needsCoreRebuild(oldCard({ coreRebuild: 1 })), false);
});
