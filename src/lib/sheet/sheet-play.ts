import { ACTION_GUIDE } from "./action-guide.ts";
import { armorPenalty, effectiveInitiative, effectiveSkill, formatPenalty } from "./catalog.ts";
import { recordedHarm } from "./combat.ts";
import {
  SHIELDS,
  armorAttributeTemp,
  armorGroupCap,
  armorRow,
  canPack,
  claimIssued,
  emptyGroups,
  emptyLoadout,
  gearPenaltyLabel,
  gearTemps,
  handsUsed,
  knownSlots,
  heldWeapon,
  livePartAp,
  packSlots,
  qualityMaxDurability,
  setArmorGroups,
  starterGear,
  weaponById,
  type ArmorGroups,
  type GearLoadout,
  type HeldShield,
  type PackItem,
} from "./gear.ts";
import { applyHpDamage, baseAttributeValue, baseBodyValue, partMaxFromBody, type PartKey } from "./hp-rules.ts";
import { skillLabel, skillTone, skillTotal } from "./skills.ts";
import { breakPenaltyFor } from "./stress-break.ts";
import { resolvePartMarks, woundSkillDelta } from "./vitals.ts";
import { ensureCharacter } from "./parse.ts";
import { cashBalance } from "./cash.ts";
import type { Character } from "./types.ts";

export const SHEET_LAB_OWNER = "lab-sheet-owner";
export const SHEET_LAB_ID = "sheetlab-lin";

export type GearPayment = { mode: "paid" | "free"; price?: number };

export type SheetAction =
  | { kind: "harm"; id: string; part: PartKey; damage: number; pierce: number; block: boolean }
  | { kind: "direct"; id: string; part: PartKey; amount: number }
  | { kind: "restore"; id: string; part: PartKey }
  | { kind: "wear"; id: string; handId: string }
  | { kind: "allocate"; id: string; groups: ArmorGroups }
  | { kind: "armor"; id: string; ap: number; payment?: GearPayment }
  | { kind: "equip"; id: string; piece: "armor" | "shield"; equipped: boolean }
  | { kind: "hold"; id: string; templateId: string; payment?: GearPayment }
  | { kind: "unhold"; id: string; handId: string }
  | { kind: "shield"; id: string; size: HeldShield["size"]; payment?: GearPayment }
  | { kind: "shield-discard"; id: string }
  | { kind: "pack-add"; id: string; item: PackItem }
  | { kind: "pack-remove"; id: string; itemId: string }
  | { kind: "pack-to-storage"; id: string; itemId: string }
  | { kind: "storage-to-pack"; id: string; itemId: string }
  | { kind: "storage-remove"; id: string; itemId: string }
  | { kind: "claim"; id: string; itemId: string };

export { starterGear } from "./gear.ts";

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

function wearArmor(character: Character, ap: number) {
  if (!armorRow(ap)) return { character, note: "沒有這一級已確認護甲。" };
  const gear = structuredClone(character.gear ?? emptyLoadout());
  const groups = emptyGroups();
  groups.torso = Math.min(ap, armorGroupCap(ap));
  gear.armor = suit(ap, groups);
  return { character: { ...character, gear }, note: `穿上 AP${ap}。` };
}

function setEquipped(character: Character, piece: "armor" | "shield", equipped: boolean) {
  if (!character.gear) return { character, note: "沒有新裝備模型。" };
  const gear = structuredClone(character.gear);
  if (piece === "armor" && gear.armor) gear.armor.equipped = equipped;
  if (piece === "shield" && gear.shield) {
    gear.shield.equipped = equipped;
    if (equipped && handsUsed(gear) > 2) return { character, note: "武器和盾牌合計最多佔用兩隻手。" };
  }
  return { character: { ...character, gear }, note: `${piece === "armor" ? "護甲" : "盾"} ${equipped ? "穿上" : "卸下"}。` };
}

function holdWeapon(character: Character, templateId: string) {
  const template = weaponById(templateId);
  if (!template || template.kind === "unarmed") return { character, note: "沒有這把武器。" };
  const gear = structuredClone(character.gear ?? starterGear());
  if (gear.hands.some((item) => item.templateId === templateId)) return { character, note: `${template.name}已經在手上。` };
  gear.hands = [...gear.hands, heldWeapon(templateId, `${character.tabId}-${templateId}`)];
  if (handsUsed(gear) > 2) return { character, note: "武器和盾牌合計最多佔用兩隻手。" };
  return { character: { ...character, gear }, note: `${template.name}已裝備。` };
}

function takeShield(character: Character, size: HeldShield["size"]) {
  const stats = SHIELDS[size];
  if (!stats) return { character, note: "沒有這面盾。" };
  const gear = structuredClone(character.gear ?? starterGear());
  gear.shield = {
    size,
    durability: stats.durability,
    equipped: true,
    ownership: "personal",
    hold: "allowed",
    carry: "allowed",
    use: "allowed",
  };
  if (handsUsed(gear) > 2) return { character, note: "武器和盾牌合計最多佔用兩隻手。" };
  return { character: { ...character, gear }, note: "已持盾。" };
}

export function gearUnlockKeys(character: Character): string[] {
  const keys = new Set<string>((character.gearUnlocked ?? []).map((k) => String(k).trim()).filter(Boolean));
  for (const hand of character.gear?.hands ?? []) keys.add(`weapon:${hand.templateId}`);
  if (character.gear?.armor) keys.add(`armor:${character.gear.armor.ap}`);
  if (character.gear?.shield) keys.add(`shield:${character.gear.shield.size}`);
  for (const w of character.weapons ?? []) if (w.name?.trim()) keys.add(`weapon-name:${w.name.trim()}`);
  for (const a of character.armors ?? []) if (a.name?.trim()) keys.add(`armor-name:${a.name.trim()}`);
  return [...keys];
}
export function isGearUnlocked(character: Character, key: string) { return gearUnlockKeys(character).includes(key); }
export function withGearUnlock(character: Character, key: string): Character {
  const keys = gearUnlockKeys(character);
  if (!keys.includes(key)) keys.push(key);
  return { ...character, gearUnlocked: keys };
}
function markTemporary(character: Character, unlockKey: string | undefined, temporary: boolean): Character {
  if (!unlockKey) return character;
  const [kind, ...rest] = unlockKey.split(":");
  const value = rest.join(":");
  const gear = character.gear ? structuredClone(character.gear) : character.gear;
  if (gear) {
    if (kind === "weapon") for (const h of gear.hands) if (h.templateId === value) h.temporary = temporary || undefined;
    if (kind === "armor" && gear.armor && String(gear.armor.ap) === value) gear.armor.temporary = temporary || undefined;
    if (kind === "shield" && gear.shield && gear.shield.size === value) gear.shield.temporary = temporary || undefined;
  }
  const weapons = (character.weapons ?? []).map((w) => kind === "weapon-name" && w.name.trim() === value ? { ...w, temporary: temporary || undefined } : w);
  const armors = (character.armors ?? []).map((a) => kind === "armor-name" && a.name.trim() === value ? { ...a, temporary: temporary || undefined } : a);
  return { ...character, gear, weapons, armors };
}

/** 任務開始休息：清走全部臨時（任務俾）物品／裝備。買咗嘅、storage、已解鎖全部保留。 */
export function clearTemporaryGear(character: Character): { character: Character; removed: string[] } {
  const removed: string[] = [];
  const gear = character.gear ? structuredClone(character.gear) : character.gear;
  if (gear) {
    gear.hands = gear.hands.filter((h) => { if (h.temporary) removed.push(weaponById(h.templateId)?.name ?? h.templateId); return !h.temporary; });
    if (gear.armor?.temporary) { removed.push(`護甲 AP${gear.armor.ap}`); gear.armor = null; }
    if (gear.shield?.temporary) { removed.push(shieldSizeLabel(gear.shield.size)); gear.shield = null; }
    const dropItem = (item: PackItem) => { const drop = item.temporary || item.ownership === "issued"; if (drop) removed.push(item.name); return !drop; };
    gear.pack = gear.pack.filter(dropItem);
    gear.storage = (gear.storage ?? []).filter(dropItem);
  }
  const weapons = (character.weapons ?? []).filter((w) => { if (w.temporary) removed.push(w.name); return !w.temporary; });
  const armors = (character.armors ?? []).filter((a) => { if (a.temporary) removed.push(a.name); return !a.temporary; });
  return { character: { ...character, gear, weapons, armors }, removed };
}

export function applyGearPayment(character: Character, payment?: GearPayment, unlockKey?: string) {
  if (unlockKey && (character.gearUnlocked ?? []).includes(unlockKey)) return { character: withGearUnlock(markTemporary(character, unlockKey, false), unlockKey) };
  if (!payment) return { character };
  if (payment.mode === "free") return { character: markTemporary(character, unlockKey, true) }; // 臨時（任務俾）：唔永久解鎖，任務開始休息移除
  const price = Math.round(Number(payment.price) || 0);
  if (price <= 0) return { error: "付費要填價錢。" };
  const balance = cashBalance(character);
  if (balance < price) return { error: `現金不足（現金 ${balance}，價錢 ${price}）。` };
  const paidCharacter = { ...markTemporary(character, unlockKey, false), downtime: { ...character.downtime, cash: balance - price, cashInitialized: true } };
  return { character: unlockKey ? withGearUnlock(paidCharacter, unlockKey) : paidCharacter, price };
}

export function sheetAccess(userId: string, gm: boolean, ticket: string, ownerId: string) {
  if (gm) return true;
  if (userId && userId === ownerId) return true;
  if (ticket && ticket === ownerId) return true;
  return false;
}

export function skillAdjust(character: Character) {
  const legacy = armorPenalty(character.armors ?? []);
  if (!character.gear) {
    return {
      mode: "legacy" as const,
      body: legacy,
      dex: legacy,
      legacy,
      lines: legacy ? [`舊護甲 ${formatPenalty(legacy)}`] : ["沒有護甲懲罰"],
    };
  }
  const temps = gearTemps(character.gear);
  const lines: string[] = [];
  if (character.gear.armor?.equipped) {
    const temp = armorAttributeTemp(character.gear.armor.ap);
    lines.push(`護甲 AP${character.gear.armor.ap} · ${gearPenaltyLabel(temp ?? 0)}`);
  } else lines.push("護甲未穿，無能力扣值");
  if (character.gear.shield?.equipped) {
    const shield = SHIELDS[character.gear.shield.size];
    const label = character.gear.shield.size === "small" ? "小盾" : character.gear.shield.size === "medium" ? "中盾" : "大盾";
    lines.push(`${label} · ${gearPenaltyLabel(shield.temp)}`);
  }
  if (legacy) lines.push(`舊護甲 ${formatPenalty(legacy)} 不重複計算`);
  return { mode: "gear" as const, body: temps.body, dex: temps.dex, legacy, lines };
}

export function tempForAttribute(character: Character, name: string) {
  const adjust = skillAdjust(character);
  if (/靈巧/.test(name)) return adjust.dex;
  if (/體術/.test(name)) return adjust.body;
  return 0;
}

/** New cards use column C. Old cards keep the skillValue column. */
export function usesBaseAttributeSkills(character: Character) {
  return Boolean(character.gear) || character.vitalsFormula === 3;
}

/** Parent pool for the four skills under one attribute. Temp is included once, only for 體術 and 靈巧. */
export function attributeSkillPool(
  character: Character,
  attr: { skillName?: string; name?: string; value?: number; skillValue?: number },
  legacyPenalty = 0,
) {
  const name = String(attr.skillName || attr.name || "");
  if (usesBaseAttributeSkills(character)) return baseAttributeValue(attr) + tempForAttribute(character, name);
  const marks = resolvePartMarks(character.parts, character.hp.current, character.hp.max, character.partMarks, character);
  return effectiveSkill(name, Number(attr.skillValue) || 0, legacyPenalty) + woundSkillDelta(name, marks);
}

export function dodgeReactionModifier(character: Character) {
  const row = (character.attributes ?? []).find((item) => /靈巧/.test(`${item.skillName || ""}${item.name || ""}`));
  if (!row) return 0;
  const spec = (row.specialties ?? []).find((name) => /閃避/.test(name) && /反應/.test(name)) ?? "閃避/反應";
  const pool = attributeSkillPool(character, row, armorPenalty(character.armors ?? []));
  const labeled = skillLabel(spec);
  const bank = character.downtime?.skillBank?.[spec] ?? character.downtime?.skillBank?.[labeled] ?? 0;
  return skillTotal(pool, skillTone(spec, character)) + breakPenaltyFor(labeled, character.stressBreaks) + bank;
}

/** Confirmed movement is 1 Zone. Dex does not add. The stored field stays for old cards. */
export function cardMovement(character: Character) {
  if (usesBaseAttributeSkills(character)) return { value: 1, zone: true as const };
  return { value: Math.round(Number(character.move) || 0), zone: false as const };
}

/** No confirmed replacement for the sheet's jump field. New cards do not apply the old wound formula. */
export function cardJump(character: Character, woundJump = 0, jumpZero = false) {
  const stored = Math.round(Number(character.jump) || 0);
  if (usesBaseAttributeSkills(character)) return stored;
  if (jumpZero) return 0;
  return Math.max(0, stored + Math.round(Number(woundJump) || 0));
}

export function cardInitiative(character: Character, legacyPenalty = 0, woundInit = 0) {
  if (usesBaseAttributeSkills(character)) return { value: dodgeReactionModifier(character), source: "dodge" as const };
  return {
    value: effectiveInitiative(character.initiative, legacyPenalty) + Math.round(Number(woundInit) || 0),
    source: "legacy" as const,
  };
}

export function partApOf(character: Character) {
  const armor = character.gear?.armor;
  return {
    head: livePartAp(armor, "head"),
    torso: livePartAp(armor, "torso"),
    lhand: livePartAp(armor, "lhand"),
    rhand: livePartAp(armor, "rhand"),
    lfoot: livePartAp(armor, "lfoot"),
    rfoot: livePartAp(armor, "rfoot"),
  };
}

function kept(before: Character, next: Character) {
  if (next.hp.max !== before.hp.max) return "這次不該改最大生命。";
  if (baseBodyValue(next) !== baseBodyValue(before)) return "這次不該改基本體術。";
  if (next.energy.max !== before.energy.max || next.energy.current !== before.energy.current) return "Energy 不該被改。";
  if (next.stress.max !== before.stress.max || next.stress.current !== before.stress.current) return "精神壓力不該被改。";
  if (JSON.stringify(next.spells) !== JSON.stringify(before.spells)) return "術式不該被改。";
  if (JSON.stringify(next.attributes) !== JSON.stringify(before.attributes)) return "基礎屬性不該被改。";
  return "";
}

export function applySheetAction(
  character: Character,
  action: SheetAction,
  applied: Record<string, true>,
): { character: Character; applied: Record<string, true>; note: string; replay: boolean } | { error: string } {
  if (!action.id) return { error: "缺少結算編號。" };
  if (applied[action.id]) return { character, applied, note: "同一筆已經記過。", replay: true };
  const parts = { ...(character.parts ?? partMaxFromBody(baseBodyValue(character))) };
  let next = character;
  let note = "";
  if (action.kind === "harm") {
    const dealt = recordedHarm({
      damage: action.damage,
      pierce: action.pierce,
      part: action.part,
      block: action.block,
      hp: { current: character.hp.current, max: character.hp.max },
      parts,
      gear: character.gear ?? null,
    });
    if (!dealt.ok) return { error: dealt.note };
    next = {
      ...character,
      hp: { ...character.hp, current: dealt.hp.current, max: character.hp.max },
      parts: dealt.parts,
      gear: dealt.gear ?? character.gear,
      downed: dealt.hp.current <= 0,
    };
    const armorBefore = character.gear?.armor?.durability;
    const armorAfter = next.gear?.armor?.durability;
    note = `實際 ${dealt.actual}。盾 ${dealt.shield}。有效 AP ${dealt.effectiveAp}。總生命 ${character.hp.current}→${dealt.hp.current}。護甲耐久 ${armorBefore ?? "—"}→${armorAfter ?? "—"}。`;
  } else if (action.kind === "direct") {
    const amount = Math.round(Number(action.amount));
    if (!Number.isFinite(amount) || amount < 1) return { error: "直接傷害至少是 1。" };
    const dealt = applyHpDamage({ current: character.hp.current, max: character.hp.max }, parts, action.part, amount);
    next = {
      ...character,
      hp: { ...character.hp, current: dealt.hp.current, max: character.hp.max },
      parts: dealt.parts,
      downed: dealt.hp.current <= 0,
    };
    note = `直接傷害 ${amount}。不計算破甲、護甲、盾，不扣耐久。總生命 ${character.hp.current}→${dealt.hp.current}。`;
  } else if (action.kind === "restore") {
    const caps = partMaxFromBody(baseBodyValue(character));
    const cap = caps[action.part];
    parts[action.part] = Math.min(cap, Math.max(0, Math.round(parts[action.part] || 0)) + 1);
    next = { ...character, parts };
    note = "只恢復這個部位 1 點，不連動總生命。";
  } else if (action.kind === "wear") {
    if (!character.gear) return { error: "沒有新武器模型。" };
    const gear = structuredClone(character.gear);
    const row = gear.hands.find((item) => item.id === action.handId);
    if (!row) return { error: "手上沒有這把武器。" };
    const template = weaponById(row.templateId);
    if (!template || template.kind === "unarmed") return { error: "徒手沒有耐久。" };
    row.durability = Math.max(0, row.durability - 1);
    next = { ...character, gear };
    note = row.durability <= 0 ? `${template.name} 耐久 0，失效，沒有刪除。` : `${template.name} 耐久 ${row.durability + 1}→${row.durability}。`;
  } else if (action.kind === "allocate") {
    if (!character.gear?.armor) return { error: "沒有穿上的新護甲。" };
    const gear = structuredClone(character.gear);
    const set = setArmorGroups(gear.armor!, action.groups, gear.inCombat);
    if (!set.ok) return { error: set.reason };
    gear.armor = set.armor;
    next = { ...character, gear };
    note = "AP 已改。雙手和雙腳各算一組。";
  } else if (action.kind === "armor") {
    const worn = wearArmor(character, action.ap);
    if (worn.character === character && !worn.note.includes("穿上")) return { error: worn.note };
    const paid = applyGearPayment(worn.character, action.payment, `armor:${action.ap}`);
    if ("error" in paid) return { error: paid.error };
    next = paid.character;
    note = worn.note + (paid.price ? ` 付費 ${paid.price}，現金剩 ${cashBalance(next)}。` : "");
  } else if (action.kind === "equip") {
    const worn = setEquipped(character, action.piece, action.equipped);
    if (worn.character === character) return { error: worn.note };
    next = worn.character;
    note = worn.note;
  } else if (action.kind === "hold") {
    const held = holdWeapon(character, action.templateId);
    if (held.character === character) return { error: held.note };
    const paid = applyGearPayment(held.character, action.payment, `weapon:${action.templateId}`);
    if ("error" in paid) return { error: paid.error };
    next = paid.character;
    note = held.note + (paid.price ? ` 付費 ${paid.price}，現金剩 ${cashBalance(next)}。` : "");
  } else if (action.kind === "unhold") {
    const gear = character.gear;
    const weapon = gear?.hands.find((row) => row.id === action.handId);
    if (!gear || !weapon || weaponById(weapon.templateId)?.kind === "unarmed") return { error: "沒有可卸下的武器。" };
    next = { ...character, gear: { ...gear, hands: gear.hands.filter((row) => row.id !== action.handId) } };
    note = "已卸下武器。";
  } else if (action.kind === "shield") {
    const taken = takeShield(character, action.size);
    if (taken.character === character) return { error: taken.note };
    const paid = applyGearPayment(taken.character, action.payment, `shield:${action.size}`);
    if ("error" in paid) return { error: paid.error };
    next = paid.character;
    note = taken.note + (paid.price ? ` 付費 ${paid.price}，現金剩 ${cashBalance(next)}。` : "");
  } else if (action.kind === "shield-discard") {
    const gear = character.gear;
    if (!gear?.shield) return { error: "沒有可丟棄的盾牌。" };
    next = { ...character, gear: { ...gear, shield: null } };
    note = "已丟棄盾牌。";
  } else if (action.kind === "pack-add") {
    if (!character.gear) return { error: "沒有背包模型。" };
    const item = { ...action.item, slots: knownSlots(action.item.name) };
    if (character.gear.pack.some((row) => row.id === item.id)) return { error: "這件已在背包裡。" };
    const check = canPack(character.gear, item);
    if (!check.ok && item.bought) {
      next = { ...character, gear: { ...character.gear, storage: [...(character.gear.storage ?? []), item] } };
      note = "背包放唔落，已放入 Storage。";
    } else {
      if (!check.ok) return { error: check.reason };
      next = { ...character, gear: { ...character.gear, pack: [...character.gear.pack, item] } };
      note = "已放入背包。穿上的護甲和手上的武器不佔格。";
    }
  } else if (action.kind === "pack-remove" || action.kind === "pack-to-storage") {
    const gear = character.gear;
    const item = gear?.pack.find((row) => row.id === action.itemId);
    if (!gear || !item) return { error: "背包裡沒有這件。" };
    // 買咗／私人道具唔喺背包就入 storage；組織配發（臨時）移除即還返，唔入 storage。
    const keep = !item.temporary && (item.bought || item.ownership === "personal");
    next = { ...character, gear: { ...gear, pack: gear.pack.filter((row) => row.id !== action.itemId), storage: keep ? [...(gear.storage ?? []), item] : (gear.storage ?? []) } };
    note = keep ? `${item.name}已放入 Storage。` : "已從背包移除。";
  } else if (action.kind === "storage-to-pack") {
    const gear = character.gear;
    const item = gear?.storage?.find((row) => row.id === action.itemId);
    if (!gear || !item) return { error: "Storage 裡沒有這件。" };
    const check = canPack(gear, item);
    if (!check.ok) return { error: check.reason };
    next = { ...character, gear: { ...gear, pack: [...gear.pack, item], storage: (gear.storage ?? []).filter((row) => row.id !== action.itemId) } };
    note = `${item.name}已搬入背包。`;
  } else if (action.kind === "storage-remove") {
    const gear = character.gear;
    if (!gear?.storage?.some((row) => row.id === action.itemId)) return { error: "Storage 裡沒有這件。" };
    next = { ...character, gear: { ...gear, storage: (gear.storage ?? []).filter((row) => row.id !== action.itemId) } };
    note = "已從 Storage 丟棄。";
  } else if (action.kind === "claim") {
    if (!character.gear) return { error: "沒有背包模型。" };
    const item = character.gear.pack.find((row) => row.id === action.itemId);
    if (!item) return { error: "背包裡沒有這件。" };
    const check = claimIssued(item.ownership);
    if (!check.ok) return { error: check.reason };
    return { error: "這件已經是私人的。" };
  }
  const broken = kept(character, next);
  if (broken) return { error: broken };
  return { character: next, applied: { ...applied, [action.id]: true }, note, replay: false };
}

export function shieldReady(gear: GearLoadout | null | undefined) {
  if (!gear?.shield?.equipped) return "沒有持盾，不能 Block。桌上宣告過才勾。";
  if (gear.shield.durability <= 0) return "盾牌耐久是 0，不能 Block。";
  return "";
}

export function packLine(gear: GearLoadout) {
  const slots = packSlots(gear);
  return slots;
}

function held(templateId: string, id: string) {
  return {
    id,
    templateId,
    quality: "standard" as const,
    durability: qualityMaxDurability("standard") ?? 10,
    ownership: "personal" as const,
    hold: "allowed" as const,
    carry: "allowed" as const,
    use: "allowed" as const,
  };
}

export function freshSheetCharacter(): Character {
  const scores = [5, 4, 3, 3, 2, 1];
  const skills = [2, 3, 1, 0, 1, 0];
  const names = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;
  const gear = emptyLoadout();
  gear.hands = [held("dagger", "lin-dagger")];
  gear.armor = {
    ap: 4,
    quality: "standard",
    durability: qualityMaxDurability("standard") ?? 10,
    groups: { head: 1, torso: 2, hands: 1, feet: 0 },
    equipped: true,
    ownership: "personal",
    hold: "allowed",
    carry: "allowed",
    use: "allowed",
  };
  gear.shield = {
    size: "medium",
    durability: 4,
    equipped: false,
    ownership: "personal",
    hold: "allowed",
    carry: "allowed",
    use: "allowed",
  };
  gear.pack = [
    { id: "torch", name: "電筒", slots: 1, ownership: "personal" },
    { id: "radio", name: "組織無線電", slots: 1, ownership: "issued" },
  ];
  const body = scores[0] ?? 0;
  const sense = scores[2] ?? 0;
  const spirit = scores[5] ?? 0;
  const hpMax = 6 + body;
  return ensureCharacter({
    tabId: SHEET_LAB_ID,
    name: "林測",
    origin: "平民",
    occupation: "測試員",
    affiliation: "隔離資料",
    age: "24",
    gender: "男",
    height: "170",
    physique: "普通",
    attributes: names.map((name, index) => ({
      name,
      value: scores[index] ?? 0,
      skillName: name,
      skillValue: skills[index] ?? 0,
      specialties: ACTION_GUIDE.find((group) => group.attr === name)?.actions.map((action) => action.name) ?? [],
    })),
    specialties: [{ label: "專長1", value: "擒抱/控制" }],
    weakness: { name: "勢力/傳聞", effect: "-3" },
    weakList: [],
    vitalsFormula: 3,
    hp: { current: hpMax, max: hpMax, label: "生命" },
    energy: { current: 3 + sense, max: 3 + sense, label: "能量" },
    stress: { current: 0, max: 2 + spirit, label: "壓力" },
    parts: partMaxFromBody(body),
    gear,
    armor: 2,
    weapons: [{ name: "舊匕首", range: "近", damage: "1d4", maxDamage: "4", req: "", law: "" }],
    armors: [{ name: "舊背心", armor: "2", req: "-1", law: "", slot: "body" }],
    spells: [{ name: "測試術", desc: "不要改", quick: false, quickEffect: "", expert: false, expertEffect: "" }],
    traits: ["冷靜"],
    tags: [],
    personality: [],
    cantrips: [],
    classTraits: [],
    subordinates: [],
    relationships: [],
    quickActions: [],
    reactions: [],
    socialActions: [],
    items: [],
    title: "",
    bio: "隔離測試角色。不是正式玩家。",
    followers: "",
    alignment: "",
    legality: "",
    wealth: "",
  });
}

export function shieldSizeLabel(size: HeldShield["size"]) {
  if (size === "small") return "小盾";
  if (size === "medium") return "中盾";
  return "大盾";
}
