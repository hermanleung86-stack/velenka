import type { Character } from "./types.ts";
import { ensureCharacter } from "./parse.ts";
import { baseBodyValue, partMaxFromBody, totalHpFromBody, HP_RULES_BATCH1, type PartKey } from "./hp-rules.ts";
import { skillTone } from "./skills.ts";
import { guardSkillValue } from "./vitals.ts";
import {
  armorGroupCap,
  armorRow,
  emptyGroups,
  emptyLoadout,
  gearTemps,
  handsUsed,
  qualityMaxDurability,
  weaponById,
  type GearLoadout,
  type ArmorGroups,
  type HeldWeapon,
} from "./gear.ts";
import {
  beginTurn,
  commitFight,
  emptyDying,
  freshTurn,
  initiativeTotal,
  previewFight,
  type Cover,
  type DefenseChoice,
  type DyingState,
  type FightInput,
  type FightPreview,
  type TestFighter,
  type TurnBudget,
} from "./combat.ts";
import { STANDARD_DCS, type ModLine } from "./checks.ts";

export const LAB_RULES = "batch3-playtest" as const;
export const LAB_ACTOR_IDS = ["lab-lin", "lab-zhou", "lab-chen", "lab-npc-guard", "lab-npc-hound"] as const;

export type LabActor = {
  id: string;
  kind: "pc" | "npc";
  ownerId: string;
  name: string;
  rev: number;
  zone: number;
  initiative: number | null;
  initiativeNote: string;
  fixedInitiative: number | null;
  turn: TurnBudget;
  dying: DyingState;
  trauma: string[];
  character: Character;
};

export type SettlementRecord = {
  id: string;
  sessionId: string;
  by: string;
  attackerId: string;
  targetId: string;
  rules: typeof LAB_RULES;
  hpRules: number;
  gearModel: string;
  at: number;
  sources: ModLine[];
  notes: string[];
  before: Snap;
  after: Snap;
  grades: string[];
  previewNote: string;
};

export type Snap = {
  attackerHp: number;
  targetHp: number;
  attackerRev: number;
  targetRev: number;
  weaponDurability: number | null;
  armorDurability: number | null;
  shieldDurability: number | null;
  dying: DyingState;
  turn: TurnBudget;
};

export type LabSession = {
  id: string;
  rev: number;
  round: number;
  order: string[];
  activeId: string | null;
  actors: LabActor[];
  log: SettlementRecord[];
};

export type AttackRequest = {
  id: string;
  attackerId: string;
  targetId: string;
  side: FightInput["side"];
  defense: DefenseChoice;
  weaponId: string;
  distance?: number;
  reachable?: boolean;
  engaged?: boolean;
  cover: Cover;
  advantage: number;
  disadvantage: number;
  dc: number;
  mods: ModLine[];
  swings: { die: number; otherDie?: number; part: PartKey; called: boolean }[];
  expected: { sessionRev: number; attackerRev: number; targetRev: number };
};

const ATTRS = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;

function resource(current: number, max: number, label: string) {
  return { current, max, label };
}

function row(name: string, value: number, skillValue: number) {
  return { name, value, skillName: name, skillValue, specialties: [] as string[] };
}

function held(templateId: string, id: string): HeldWeapon {
  return {
    id,
    templateId,
    quality: "standard",
    durability: qualityMaxDurability("standard") ?? 10,
    ownership: "personal",
    hold: "allowed",
    carry: "allowed",
    use: "allowed",
  };
}

function suit(ap: number, groups: ArmorGroups) {
  return {
    ap,
    quality: "standard" as const,
    durability: qualityMaxDurability("standard") ?? 10,
    groups,
    equipped: true,
    ownership: "personal" as const,
    hold: "allowed" as const,
    carry: "allowed" as const,
    use: "allowed" as const,
  };
}

function card(input: {
  id: string;
  name: string;
  origin: string;
  scores: number[];
  skills: number[];
  gear: GearLoadout | undefined;
  legacyArmor?: number;
  formula?: 2 | 3;
  hp?: { current: number; max: number };
  weapons?: Character["weapons"];
}): Character {
  const formula = input.formula ?? HP_RULES_BATCH1;
  const body = input.scores[0] ?? 0;
  const sense = input.scores[2] ?? 0;
  const spirit = input.scores[5] ?? 0;
  const hpMax = formula === 3 ? totalHpFromBody(body) : 4 + (input.scores[1] ?? 0);
  const hp = input.hp ?? { current: hpMax, max: hpMax };
  return ensureCharacter({
    tabId: input.id,
    name: input.name,
    origin: input.origin,
    attributes: ATTRS.map((name, index) => row(name, input.scores[index] ?? 0, input.skills[index] ?? 0)),
    vitalsFormula: formula,
    hp: resource(hp.current, hp.max, "生命"),
    energy: resource(3 + sense, 3 + sense, "能量"),
    stress: resource(0, 2 + spirit, "壓力"),
    parts: formula === 3 ? partMaxFromBody(body) : undefined,
    gear: input.gear,
    armor: input.legacyArmor ?? 0,
    weapons: input.weapons ?? [],
    armors: input.legacyArmor ? [{ name: "舊背心", armor: String(input.legacyArmor), req: "", law: "" }] : [],
    spells: [{ name: "測試術", desc: "不要改", quick: false, quickEffect: "", expert: false, expertEffect: "" }],
    specialties: [],
    weakness: null,
    weakList: [],
  });
}

export function seedSession(): LabSession {
  const linGear = emptyLoadout();
  linGear.hands = [held("dagger", "lin-dagger")];
  linGear.armor = suit(4, { head: 1, torso: 2, hands: 1, feet: 0 });
  const chenGear = emptyLoadout();
  chenGear.hands = [held("fists", "chen-fists")];
  chenGear.shield = { size: "medium", durability: 4, equipped: true, ownership: "personal", hold: "allowed", carry: "allowed", use: "allowed" };
  chenGear.armor = suit(6, { head: 1, torso: 2, hands: 2, feet: 1 });
  const zhouGear = emptyLoadout();
  zhouGear.hands = [held("staff", "zhou-staff")];
  const guardGear = emptyLoadout();
  guardGear.hands = [held("blade", "guard-blade")];
  guardGear.armor = suit(2, { head: 0, torso: 1, hands: 1, feet: 0 });
  const houndGear = emptyLoadout();
  houndGear.hands = [held("fists", "hound-fists")];
  const actors: LabActor[] = [
    actor("lab-lin", "pc", "lab-player-a", card({ id: "lab-lin", name: "林測", origin: "平民", scores: [5, 4, 3, 3, 2, 1], skills: [2, 3, 1, 0, 1, 0], gear: linGear, legacyArmor: 2 })),
    actor("lab-zhou", "pc", "lab-player-b", card({ id: "lab-zhou", name: "周測", origin: "菁英", scores: [3, 2, 4, 2, 3, 1], skills: [1, 2, 3, 0, 2, 1], gear: zhouGear })),
    actor("lab-chen", "pc", "lab-player-c", card({ id: "lab-chen", name: "陳測", origin: "軍戶", scores: [4, 5, 2, 1, 3, 3], skills: [2, 4, 0, 0, 1, 2], gear: chenGear })),
    actor("lab-npc-guard", "npc", "", card({ id: "lab-npc-guard", name: "街哨", origin: "軍戶", scores: [4, 3, 2, 2, 2, 2], skills: [2, 1, 0, 0, 0, 0], gear: guardGear }), 14),
    actor("lab-npc-hound", "npc", "", card({ id: "lab-npc-hound", name: "獵犬", origin: "", scores: [3, 4, 3, 1, 1, 2], skills: [1, 2, 0, 0, 0, 0], gear: houndGear }), 16),
  ];
  return { id: "lab-session", rev: 1, round: 0, order: [], activeId: null, actors, log: [] };
}

function actor(id: string, kind: LabActor["kind"], ownerId: string, character: Character, fixed: number | null = null): LabActor {
  return {
    id,
    kind,
    ownerId,
    name: character.name,
    rev: 1,
    zone: 0,
    initiative: kind === "npc" ? fixed : null,
    initiativeNote: kind === "npc" ? "GM 固定先攻" : "尚未記入",
    fixedInitiative: fixed,
    turn: freshTurn(),
    dying: emptyDying(),
    trauma: [],
    character,
  };
}

export function decideAccess(userId: string, gm: boolean, row: LabActor) {
  if (!userId && !gm) return false;
  if (gm) return true;
  return row.kind === "pc" && row.ownerId === userId;
}

export function findActor(session: LabSession, id: string) {
  return session.actors.find((row) => row.id === id) ?? null;
}

export type SheetProfile = {
  attributeName: string;
  attribute: number;
  skillAttr: FightInput["skillAttr"];
  originName: string;
  origin: number;
  trainings: number[];
  conditions: ModLine[];
  experienceSources: number;
  notes: string[];
  temps: { body: number; dex: number };
};

export function readSheetProfile(character: Character, weaponId: string, facet: "attack" | "dodge" = "attack"): SheetProfile {
  const weapon = weaponById(weaponId);
  const attributeName = facet === "dodge" ? "靈巧" : weapon?.kind === "ranged" ? "靈巧" : "體術";
  const block = (character.attributes ?? []).find((item) => item.skillName.trim() === attributeName || item.name.trim() === attributeName);
  const attribute = Math.round(Number(block?.value) || 0);
  const training = Math.round(Number(block?.skillValue) || 0);
  const tone = skillTone(attributeName, { ...character, specialties: character.specialties ?? [] });
  const conditions: ModLine[] = [];
  const notes = [
    `屬性取自角色卡${attributeName}基本值 ${attribute}，不是事後手填。`,
    `Training 只用${attributeName}的技能值 ${training}。同類只留最高一項，由結算函式負責。`,
    `出身「${character.origin || "未填"}」沒有已確認的數值加成，這次 Origin 加 0。`,
    "角色卡沒有已確認的 Experience 欄，不加優勢來源。",
  ];
  if (tone === "strong") conditions.push({ source: "強項", value: 3 });
  if (tone === "weak") conditions.push({ source: "弱點", value: -3 });
  if (!conditions.length) notes.push("沒有已生效、且已確認的強項或弱點。未確認的部位 Debuff 不加。");
  const temps = character.gear ? gearTemps(character.gear) : { body: 0, dex: 0, armorValid: true };
  notes.push(`護甲／盾 Temp 體術 ${temps.body}、靈巧 ${temps.dex}。結算只套一次，不另加舊護甲數字。`);
  if ((character.armor ?? 0) > 0 || (character.armors ?? []).length > 0) {
    notes.push("舊護甲欄保留，不換成 AP，也不和新護甲相加。");
  }
  return {
    attributeName,
    attribute,
    skillAttr: attributeName === "體術" ? "body" : attributeName === "靈巧" ? "dex" : "other",
    originName: character.origin || "",
    origin: 0,
    trainings: [training],
    conditions,
    experienceSources: 0,
    notes,
    temps: { body: temps.body, dex: temps.dex },
  };
}

export function dodgeFromCard(character: Character) {
  const row = (character.attributes ?? []).find((item) => item.skillName.trim() === "靈巧" || item.name.trim() === "靈巧");
  const named = (row?.specialties ?? []).some((name) => /閃避|反應/.test(name));
  if (!named) return { value: 0, note: "角色卡沒有已確認的閃避／反應數值，先攻只加 0。" };
  return { value: Math.round(Number(row?.skillValue) || 0), note: "閃避／反應用靈巧技能值。" };
}

function toFighter(row: LabActor): TestFighter {
  return {
    name: row.character.name,
    baseBody: baseBodyValue(row.character),
    dodgeSkill: dodgeFromCard(row.character).value,
    enduranceSkill: guardSkillValue(row.character),
    hp: { current: row.character.hp.current, max: row.character.hp.max },
    parts: row.character.parts ?? partMaxFromBody(baseBodyValue(row.character)),
    energy: { current: row.character.energy.current, max: row.character.energy.max },
    stress: { current: row.character.stress.current, max: row.character.stress.max },
    gear: row.character.gear ?? null,
    legacyWeapons: row.character.weapons ?? [],
    turn: { ...row.turn },
    dying: { ...row.dying },
    trauma: [...row.trauma],
    applied: {},
  };
}

export function buildAttack(session: LabSession, request: AttackRequest): { input: FightInput; profile: SheetProfile; attacker: LabActor; target: LabActor } | { error: string } {
  const attacker = findActor(session, request.attackerId);
  const target = findActor(session, request.targetId);
  if (!attacker || !target) return { error: "場次裡沒有這個人。" };
  if (attacker.id === target.id) return { error: "不能打自己。" };
  if (session.activeId && session.activeId !== attacker.id) return { error: "還沒有輪到這個人。" };
  if (attacker.dying.dead) return { error: "已經死亡。資料還在，不能再行動。" };
  if (!(STANDARD_DCS as readonly number[]).includes(request.dc)) return { error: "DC 要用已列出的標準值。" };
  const weapon = weaponById(request.weaponId);
  if (!weapon) return { error: "沒有這把武器。" };
  const heldRow = attacker.character.gear?.hands.find((item) => item.templateId === request.weaponId);
  if (weapon.kind !== "unarmed" && heldRow && heldRow.durability <= 0) return { error: "耐久是 0，這件裝備失效，不刪除。" };
  if (weapon.kind !== "unarmed" && !heldRow) return { error: "這件武器不在手上。舊武器欄不會自動轉成 V6。" };
  const roller = request.side === "incoming" && request.defense === "dodge" ? target : attacker;
  const profile = readSheetProfile(roller.character, request.weaponId, request.side === "incoming" && request.defense === "dodge" ? "dodge" : "attack");
  const zones = Math.abs(attacker.zone - target.zone);
  const distance = request.distance ?? zones;
  const reachable = request.reachable ?? (weapon.kind === "ranged" || distance === 0);
  const fighter = request.side === "incoming" ? toFighter(target) : toFighter(attacker);
  const other = request.side === "incoming" ? attacker : target;
  const input: FightInput = {
    id: request.id,
    side: request.side,
    defense: request.defense,
    weaponId: request.weaponId,
    dualWield: false,
    distance,
    reachable,
    engaged: Boolean(request.engaged),
    cover: request.cover,
    advantage: Math.max(0, request.advantage) + profile.experienceSources,
    disadvantage: Math.max(0, request.disadvantage),
    attribute: profile.attribute,
    origin: profile.origin,
    trainings: profile.trainings,
    skillAttr: profile.skillAttr,
    dc: request.dc,
    swings: request.swings,
    extra: [...profile.conditions, ...request.mods],
    fighter,
    target: { hp: { ...other.character.hp }, parts: other.character.parts ?? partMaxFromBody(0), armor: other.character.gear ?? null },
  };
  return { input, profile, attacker, target };
}

export function previewAttack(session: LabSession, request: AttackRequest) {
  const built = buildAttack(session, request);
  if ("error" in built) return built;
  const preview = previewFight(built.input);
  return { ...built, preview };
}

export function applyConfirmed(session: LabSession, request: AttackRequest, by: string, at: number): { session: LabSession; preview: FightPreview; replay: boolean } | { error: string } {
  const prior = session.log.find((row) => row.id === request.id);
  if (prior) return { session, preview: replayPreview(prior), replay: true };
  if (request.expected.sessionRev !== session.rev) return { error: "場次版本已經變了。先重整，不要覆蓋別人的結算。" };
  const attacker = findActor(session, request.attackerId);
  const target = findActor(session, request.targetId);
  if (!attacker || !target) return { error: "場次裡沒有這個人。" };
  if (attacker.rev !== request.expected.attackerRev || target.rev !== request.expected.targetRev) {
    return { error: "角色版本已經變了。這筆結算沒有寫入。" };
  }
  const previewed = previewAttack(session, request);
  if ("error" in previewed) return previewed;
  if (!previewed.preview.ok) return { error: previewed.preview.note || "這筆不能確認。" };
  const committed = commitFight(previewed.input.fighter, previewed.preview);
  if (!committed.applied) return { error: "這筆結算沒有寫入。" };
  const next = structuredClone(session);
  const left = findActor(next, attacker.id)!;
  const right = findActor(next, target.id)!;
  const before = snapOf(attacker, target, attacker.turn, request.weaponId);
  if (request.side === "player-attack") {
    left.character = { ...left.character, gear: committed.fighter.gear ?? left.character.gear, hp: keepMax(left.character.hp, committed.fighter.hp), energy: left.character.energy, stress: left.character.stress };
    left.turn = committed.fighter.turn;
    right.character = { ...right.character, hp: keepMax(right.character.hp, committed.targetHp), parts: committed.targetParts, gear: committed.targetGear ?? right.character.gear };
  } else {
    right.character = {
      ...right.character,
      hp: keepMax(right.character.hp, committed.fighter.hp),
      parts: committed.fighter.parts,
      gear: committed.fighter.gear ?? right.character.gear,
      energy: right.character.energy,
      stress: right.character.stress,
    };
    right.turn = committed.fighter.turn;
    right.dying = committed.fighter.dying;
    right.trauma = committed.fighter.trauma;
    left.turn = { ...left.turn, main: true };
  }
  if (right.character.hp.current <= 0 && right.character.vitalsFormula === 3) right.character = { ...right.character, downed: true };
  if (left.character.hp.current <= 0 && left.character.vitalsFormula === 3) left.character = { ...left.character, downed: true };
  markDown(request.side === "player-attack" ? right : right);
  left.rev += 1;
  right.rev += 1;
  next.rev += 1;
  const after = snapOf(left, right, request.side === "incoming" ? right.turn : left.turn, request.weaponId);
  next.log = [...next.log, {
    id: request.id,
    sessionId: session.id,
    by,
    attackerId: attacker.id,
    targetId: target.id,
    rules: LAB_RULES,
    hpRules: HP_RULES_BATCH1,
    gearModel: left.character.gear?.model ?? "none",
    at,
    sources: [
      { source: previewed.profile.attributeName, value: previewed.profile.attribute },
      { source: "Origin", value: previewed.profile.origin },
      { source: "Training", value: Math.max(...previewed.profile.trainings) },
      ...previewed.profile.conditions,
      ...request.mods,
    ],
    notes: previewed.profile.notes,
    before,
    after,
    grades: previewed.preview.grades,
    previewNote: previewed.preview.note,
  }];
  return { session: next, preview: previewed.preview, replay: false };
}

function markDown(row: LabActor) {
  if (row.character.hp.current > 0 || row.dying.dead || row.dying.active) return;
  row.dying = { active: true, stable: false, dead: false, successes: 0, failures: 0 };
}

function keepMax(previous: Character["hp"], next: { current: number; max: number }) {
  return { ...previous, current: next.current, max: previous.max };
}

function snapOf(attacker: LabActor, target: LabActor, turn: TurnBudget, weaponId: string): Snap {
  const weapon = attacker.character.gear?.hands.find((item) => item.templateId === weaponId)?.durability ?? null;
  return {
    attackerHp: attacker.character.hp.current,
    targetHp: target.character.hp.current,
    attackerRev: attacker.rev,
    targetRev: target.rev,
    weaponDurability: weapon,
    armorDurability: target.character.gear?.armor?.durability ?? null,
    shieldDurability: target.character.gear?.shield?.durability ?? null,
    dying: target.dying,
    turn,
  };
}

function replayPreview(record: SettlementRecord): FightPreview {
  return {
    id: record.id,
    ok: true,
    note: "這筆結算已經寫過，不會再扣一次。",
    lines: record.sources,
    grades: record.grades,
    strikes: [],
    beforeHp: record.before.targetHp,
    afterHp: record.after.targetHp,
    beforeParts: partMaxFromBody(0),
    afterParts: partMaxFromBody(0),
    gear: null,
    targetGear: null,
    turn: record.after.turn,
    dying: record.after.dying,
    trauma: [],
    disabled: [],
    jam: [],
    durabilityNote: "",
    weaponWear: "",
    hp: { current: record.after.attackerHp, max: record.after.attackerHp },
    parts: partMaxFromBody(0),
    targetHp: { current: record.after.targetHp, max: record.after.targetHp },
    targetParts: partMaxFromBody(0),
  };
}

export function submitInitiative(row: LabActor, die: number | null) {
  if (row.kind === "npc") {
    const value = row.fixedInitiative ?? 0;
    return { initiative: value, note: `GM 固定先攻 ${value}` };
  }
  if (die == null || die < 1 || die > 20) return { error: "玩家先攻要填 1 到 20 的實體骰。App 不代擲。" };
  const dodge = dodgeFromCard(row.character);
  const rolled = initiativeTotal(die, dodge.value);
  return { initiative: rolled.total, note: `${rolled.lines.map((item) => `${item.source} ${item.value}`).join(" + ")} = ${rolled.total}。${dodge.note}` };
}

export function orderedIds(actors: LabActor[]) {
  return [...actors].sort((a, b) => (b.initiative ?? -1) - (a.initiative ?? -1) || a.id.localeCompare(b.id)).map((row) => row.id);
}

export function startRound(session: LabSession): LabSession | { error: string } {
  if (session.actors.some((row) => row.initiative == null)) return { error: "還有人沒有先攻。" };
  const order = orderedIds(session.actors);
  return {
    ...session,
    rev: session.rev + 1,
    round: session.round + 1,
    order,
    activeId: order[0] ?? null,
    actors: session.actors.map((row) => ({ ...row, turn: beginTurn(row.turn), rev: row.rev + 1 })),
  };
}

export function wearWeapon(character: Character, templateId: string): { character: Character; note: string } {
  const template = weaponById(templateId);
  if (!template) return { character, note: "沒有這把武器。" };
  const gear = structuredClone(character.gear ?? emptyLoadout());
  const existing = gear.hands.find((item) => item.templateId === templateId);
  if (existing) {
    return { character, note: `${template.name}已經在手上。耐久 ${existing.durability}。Temp ${gearTemps(gear).body}。最大生命仍是 ${character.hp.max}。` };
  }
  const nextHand = held(templateId, `${character.tabId}-${templateId}`);
  const others = gear.hands.filter((item) => item.templateId !== templateId);
  gear.hands = [nextHand, ...others].slice(0, 2);
  if (handsUsed(gear) > 2) return { character, note: "手上超過兩隻手的容量。" };
  const before = { hp: character.hp.max, body: baseBodyValue(character), energy: character.energy.max };
  const next = { ...character, gear };
  if (next.hp.max !== before.hp || baseBodyValue(next) !== before.body || next.energy.max !== before.energy) {
    return { character, note: "裝備不應該改到最大生命、基本屬性或 Energy。" };
  }
  return { character: next, note: `${template.name}已裝備。Temp ${gearTemps(next.gear).body}。最大生命仍是 ${next.hp.max}。` };
}

export function dropWeapon(character: Character, templateId: string) {
  if (!character.gear) return { character, note: "沒有新裝備模型。" };
  const gear = structuredClone(character.gear);
  gear.hands = gear.hands.filter((item) => item.templateId !== templateId);
  return { character: { ...character, gear }, note: "已卸下。物品還在手上清單外，沒有刪除舊武器欄。" };
}

export function wearArmor(character: Character, ap: number) {
  const listed = armorRow(ap);
  if (!listed) return { character, note: "沒有這一級已確認護甲。" };
  const gear = structuredClone(character.gear ?? emptyLoadout());
  const groups = emptyGroups();
  groups.torso = Math.min(ap, armorGroupCap(ap));
  gear.armor = suit(ap, groups);
  const next = { ...character, gear };
  return { character: next, note: `穿上 AP${ap}。Temp ${gearTemps(next.gear).body}。最大生命仍是 ${next.hp.max}。` };
}

export function setEquipped(character: Character, piece: "armor" | "shield", equipped: boolean) {
  if (!character.gear) return { character, note: "沒有新裝備模型。" };
  const gear = structuredClone(character.gear);
  if (piece === "armor" && gear.armor) gear.armor.equipped = equipped;
  if (piece === "shield" && gear.shield) gear.shield.equipped = equipped;
  const next = { ...character, gear };
  return { character: next, note: `${piece === "armor" ? "護甲" : "盾"} ${equipped ? "穿上" : "卸下"}。Temp ${gearTemps(next.gear).body}。` };
}

export function legacyUntouched(character: Character) {
  return {
    weapons: character.weapons,
    armors: character.armors,
    armor: character.armor,
    spells: character.spells,
    energy: character.energy,
    stress: character.stress,
    gear: character.gear,
  };
}
