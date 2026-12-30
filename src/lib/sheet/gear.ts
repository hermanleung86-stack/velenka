import type { Character, Weapon } from "./types.ts";
import { totalHpFromBody } from "./hp-rules.ts";
import { PACK_CATALOG } from "./pack-catalog.ts";

/** Weapon V6 / armor V4 / shield V7. Playtest baseline, not a final balance pass. */
export const GEAR_MODEL = "v6-playtest" as const;

export const QUALITIES = ["poor", "standard", "fine", "professional", "special"] as const;
export type GearQuality = (typeof QUALITIES)[number];

export const LEGALITIES = ["L0", "L1", "L2", "L3", "L4"] as const;
export type Legality = (typeof LEGALITIES)[number];

export type GearOwnership = "personal" | "issued";
export type GearPermit = "allowed" | "denied" | "unset";

export type ArmorGroups = { head: number; torso: number; hands: number; feet: number };

export type WeaponTemplate = {
  id: string;
  name: string;
  kind: "unarmed" | "melee" | "ranged";
  damage: number;
  pierce: number;
  zone: string;
  hands: number;
  attacks: number;
  legality: Legality | "L3-L4";
  /** Ordinary-quality list price. L3–L4 figures are valuations, not a shop price. */
  listPrice: number;
  shop: boolean;
};

export type HeldWeapon = {
  /** 臨時（任務俾）：任務開始休息時移除。買過／已解鎖唔算。 */
  temporary?: boolean;
  id: string;
  templateId: string;
  quality: GearQuality;
  durability: number;
  ownership: GearOwnership;
  hold: GearPermit;
  carry: GearPermit;
  use: GearPermit;
};

export type WornArmor = {
  temporary?: boolean;
  ap: number;
  quality: GearQuality;
  durability: number;
  groups: ArmorGroups;
  allocationConfirmed?: boolean;
  equipped: boolean;
  ownership: GearOwnership;
  hold: GearPermit;
  carry: GearPermit;
  use: GearPermit;
};

export type HeldShield = {
  temporary?: boolean;
  size: "small" | "medium" | "large";
  durability: number;
  equipped: boolean;
  ownership: GearOwnership;
  hold: GearPermit;
  carry: GearPermit;
  use: GearPermit;
};

export type PackItem = {
  id: string;
  name: string;
  /** null means the rulebook has not locked a size. Never invent one. */
  slots: number | null;
  ownership: GearOwnership;
  /** 付費買過：唔喺背包就入 storage，唔會唔見。臨時（任務俾）唔算。 */
  bought?: boolean;
  /** 臨時（任務俾）：任務開始休息時移除，唔入 storage。 */
  temporary?: boolean;
};

export type GearLoadout = {
  model: typeof GEAR_MODEL;
  inCombat: boolean;
  armor: WornArmor | null;
  shield: HeldShield | null;
  hands: HeldWeapon[];
  pack: PackItem[];
  /** Storage：買咗但唔喺背包嘅道具放呢度，無格數上限，可搬返入背包。舊卡缺省當空。 */
  storage?: PackItem[];
};

const QUALITY_DURABILITY: Record<Exclude<GearQuality, "special">, number> = {
  poor: 5,
  standard: 10,
  fine: 15,
  professional: 20,
};

const QUALITY_PRICE: Record<Exclude<GearQuality, "special">, number> = {
  poor: 0.5,
  standard: 1,
  fine: 2,
  professional: 4,
};

export const ARMOR_TABLE = [
  { ap: 1, cap: 1, temp: 0, price: 50, legality: "L0" },
  { ap: 2, cap: 1, temp: 0, price: 120, legality: "L0" },
  { ap: 3, cap: 1, temp: 0, price: 250, legality: "L0" },
  { ap: 4, cap: 2, temp: -1, price: 400, legality: "L0" },
  { ap: 5, cap: 2, temp: -1, price: 650, legality: "L1" },
  { ap: 6, cap: 3, temp: -2, price: 1000, legality: "L1" },
  { ap: 7, cap: 3, temp: -2, price: 1500, legality: "L2" },
  { ap: 8, cap: 4, temp: -3, price: 2200, legality: "L2" },
  { ap: 9, cap: 4, temp: -3, price: 3200, legality: "L3" },
  { ap: 10, cap: 5, temp: -3, price: 4500, legality: "L3" },
  { ap: 11, cap: 5, temp: -4, price: 6500, legality: "L4" },
  { ap: 12, cap: 6, temp: -4, price: 9000, legality: "L4" },
] as const;

export const SHIELDS = {
  small: { durability: 2, temp: -1, hands: 1, legality: "L0" as Legality, price: 150 },
  medium: { durability: 4, temp: -2, hands: 1, legality: "L1" as Legality, price: 350 },
  large: { durability: 6, temp: -3, hands: 2, legality: "L2" as Legality, price: 700 },
} as const;

const slotsByName = new Map<string, number>(PACK_CATALOG.map(({ name, slots }) => [name, slots]));

/** Listed in the book as not yet confirmed. Not a shop price. */
export const AMMO_SUPPLY_UNCONFIRMED = [
  { name: "投擲／氣槍", fee: 10 },
  { name: "弓弩", fee: 20 },
  { name: "手槍", fee: 30 },
  { name: "散彈槍", fee: 50 },
  { name: "衝鋒槍", fee: 60 },
  { name: "步槍", fee: 60 },
  { name: "精準步槍", fee: 80 },
  { name: "機關槍", fee: 120 },
] as const;

function weapon(
  id: string,
  name: string,
  kind: WeaponTemplate["kind"],
  damage: number,
  pierce: number,
  zone: string,
  hands: number,
  legality: WeaponTemplate["legality"],
  listPrice: number,
  attacks = 1,
): WeaponTemplate {
  const shop = legality === "L0" || legality === "L1" || legality === "L2";
  return { id, name, kind, damage, pierce, zone, hands, attacks, legality, listPrice, shop };
}

export const WEAPONS: WeaponTemplate[] = [
  weapon("fists", "拳腳", "unarmed", 1, 0, "0", 0, "L0", 0),
  weapon("belt", "皮帶", "melee", 1, 0, "0", 1, "L0", 20),
  weapon("utility-knife", "萬用刀", "melee", 1, 1, "0", 1, "L1", 50),
  weapon("dagger", "匕首", "melee", 1, 1, "0", 1, "L1", 100),
  weapon("club", "木棒", "melee", 2, 0, "0", 1, "L1", 30),
  weapon("rod", "金屬棒", "melee", 2, 0, "0", 1, "L1", 80),
  weapon("hammer", "錘子", "melee", 2, 0, "0", 1, "L1", 100),
  weapon("shortsword", "短劍", "melee", 2, 1, "0", 1, "L2", 250),
  weapon("blade", "大刀", "melee", 3, 1, "0", 2, "L2", 500),
  weapon("maul", "大錘", "melee", 3, 1, "0", 2, "L2", 450),
  weapon("staff", "長棍", "melee", 2, 1, "0-1", 2, "L1", 150),
  weapon("spear", "長矛", "melee", 2, 1, "0-1", 2, "L2", 300),
  weapon("thrown", "投擲武器", "ranged", 1, 0, "0-1", 1, "L1", 80),
  weapon("airgun", "氣槍", "ranged", 1, 0, "0-2", 1, "L1", 400),
  weapon("bow", "弓", "ranged", 2, 1, "1-3", 2, "L2", 600),
  weapon("crossbow", "弩", "ranged", 2, 1, "1-3", 2, "L2", 900),
  weapon("pistol", "手槍", "ranged", 2, 1, "0-2", 1, "L3", 2000),
  weapon("smg", "衝鋒槍", "ranged", 1, 0, "0-2", 2, "L3", 4000, 3),
  weapon("shotgun", "散彈槍", "ranged", 4, 1, "0-1", 2, "L3", 3500),
  weapon("rifle", "步槍", "ranged", 3, 2, "1-4", 2, "L3-L4", 5000),
  weapon("dmr", "精準步槍", "ranged", 4, 3, "3-5", 2, "L4", 12000),
  weapon("mg", "機關槍", "ranged", 2, 1, "2-4", 2, "L4", 18000, 2),
];

export const WEAPON_CATEGORIES = ["單手近戰", "雙手近戰", "投擲／氣槍", "弓弩", "槍械"] as const;
export type WeaponCategory = (typeof WEAPON_CATEGORIES)[number];

export function weaponCategory(row: WeaponTemplate): WeaponCategory | null {
  if (row.kind === "unarmed") return null;
  if (row.id === "thrown" || row.id === "airgun") return "投擲／氣槍";
  if (row.id === "bow" || row.id === "crossbow") return "弓弩";
  if (row.kind === "ranged") return "槍械";
  if (row.hands >= 2) return "雙手近戰";
  return "單手近戰";
}

export function weaponMatchesLegality(row: WeaponTemplate, legality: string) {
  if (!legality) return true;
  if (row.legality === "L3-L4") return legality === "L3" || legality === "L4";
  return row.legality === legality;
}

export function weaponById(id: string) {
  return WEAPONS.find((row) => row.id === id) ?? null;
}

export function gearPenaltyLabel(value: number) {
  return value < 0 ? `體術 −${-value}、靈巧 −${-value}` : "無能力扣值";
}

export function armorGroupCap(ap: number) {
  const total = Math.max(0, Math.round(ap));
  if (total <= 0) return 0;
  return Math.max(1, Math.floor(total / 2));
}

export function armorAttributeTemp(ap: number) {
  const total = Math.round(ap);
  if (total <= 0) return 0;
  return armorRow(total)?.temp ?? null;
}

export function armorRow(ap: number) {
  return ARMOR_TABLE.find((row) => row.ap === Math.round(ap)) ?? null;
}

export function qualityMaxDurability(quality: GearQuality) {
  if (quality === "special") return null;
  return QUALITY_DURABILITY[quality];
}

export function qualityListPrice(listPrice: number, quality: GearQuality) {
  if (quality === "special") return null;
  return listPrice * QUALITY_PRICE[quality];
}

export function emptyGroups(): ArmorGroups {
  return { head: 0, torso: 0, hands: 0, feet: 0 };
}

export function allocationOk(ap: number, groups: ArmorGroups) {
  const cap = armorGroupCap(ap);
  const values = [groups.head, groups.torso, groups.hands, groups.feet].map((value) => Math.round(Number(value) || 0));
  if (values.some((value) => value < 0)) return { ok: false as const, reason: "分配不能是負數。" };
  if (values.some((value) => value > cap)) return { ok: false as const, reason: `每一組最多 ${cap}。` };
  const used = values.reduce((sum, value) => sum + value, 0);
  if (used > Math.max(0, Math.round(ap))) return { ok: false as const, reason: "四組加起來不能超過總 AP。" };
  return { ok: true as const, used, cap };
}

export function shieldStats(size: HeldShield["size"]) {
  return SHIELDS[size];
}

export function gearTemps(loadout: GearLoadout) {
  const armorTemp = loadout.armor?.equipped ? armorAttributeTemp(loadout.armor.ap) : 0;
  const shield = loadout.shield?.equipped ? SHIELDS[loadout.shield.size].temp : 0;
  return { body: (armorTemp ?? 0) + shield, dex: (armorTemp ?? 0) + shield, armorValid: armorTemp != null };
}

/** Temp is only a condition. Maximum HP still uses the untouched base 體術. */
export function hpAfterGearTemp(baseBody: number, loadout: GearLoadout) {
  const temps = gearTemps(loadout);
  return { maxHp: totalHpFromBody(baseBody), baseBody, temps };
}

export function partGroup(part: "head" | "torso" | "lhand" | "rhand" | "lfoot" | "rfoot"): keyof ArmorGroups {
  if (part === "head" || part === "torso") return part;
  if (part === "lhand" || part === "rhand") return "hands";
  return "feet";
}

/** Worn armor that still has durability. A spent suit keeps its burden, but its AP is already gone. */
export function livePartAp(armor: WornArmor | null | undefined, part: "head" | "torso" | "lhand" | "rhand" | "lfoot" | "rfoot") {
  if (!armor?.equipped || armor.durability <= 0) return 0;
  return Math.max(0, Math.round(Number(armor.groups[partGroup(part)]) || 0));
}

/** Natural faces that jam. Null means this quality is not on the confirmed table. */
export function jamCeiling(quality: GearQuality, current: number, max: number | null) {
  if (quality === "special" || max == null || max <= 0 || current <= 0) return null;
  const ratio = current / max;
  const band = ratio > 0.5 ? "ok" : ratio > 0.25 ? "worn" : "severe";
  const table = {
    poor: { ok: 1, worn: 2, severe: 3 },
    standard: { ok: 1, worn: 2, severe: 3 },
    fine: { ok: 0, worn: 1, severe: 2 },
    professional: { ok: 0, worn: 0, severe: 1 },
  } as const;
  return table[quality][band];
}

export function readGearLoadout(raw: unknown): GearLoadout | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Partial<GearLoadout>;
  if (row.model !== GEAR_MODEL) return undefined;
  if (!Array.isArray(row.hands) || !Array.isArray(row.pack)) return undefined;
  if (row.storage != null && !Array.isArray(row.storage)) return undefined;
  return { ...row, storage: row.storage ?? [] } as GearLoadout;
}

export function durabilityMax(kind: "weapon" | "armor" | "shield", quality: GearQuality, shield?: HeldShield["size"]) {
  if (kind === "shield") return shield ? SHIELDS[shield].durability : 0;
  return qualityMaxDurability(quality);
}

export function applyDurability(current: number, max: number, delta: number) {
  const next = Math.max(0, Math.min(max, Math.round(current) + Math.round(delta)));
  return { current: next, max, active: next > 0, removed: false };
}

export function repairCostWeaponArmor(standardPrice: number, restore: number) {
  const points = Math.max(0, Math.round(restore));
  return Math.ceil(Math.max(0, standardPrice) * 0.02 * points);
}

export function repairCostShield(standardPrice: number, restore: number, maxDurability: number) {
  const points = Math.max(0, Math.round(restore));
  const max = Math.max(1, Math.round(maxDurability));
  return Math.ceil(Math.max(0, standardPrice) * 0.2 * (points / max));
}

export const FIELD_REPAIR = {
  check: "知識／法律・科技 DC13",
  success: 2,
  excellent: 3,
  toolbox: 200,
  materials: 50,
  tries: 1,
} as const;

export function fieldRepair(current: number, max: number, result: "success" | "excellent" | "fail", alreadyTried: boolean) {
  if (alreadyTried) return { current, gained: 0, note: "這件裝備本任務已經試過一次。" };
  if (result === "fail") return { current, gained: 0, note: "失敗不恢復耐久。" };
  const gain = result === "excellent" ? FIELD_REPAIR.excellent : FIELD_REPAIR.success;
  const next = Math.min(max, Math.max(0, current) + gain);
  return { current: next, gained: next - Math.max(0, current), note: "臨時維修不能超過最大耐久。" };
}

export const BACKPACK_SLOTS = 10;

export function knownSlots(name: string) {
  return slotsByName.get(name) ?? null;
}

export function handsUsed(loadout: GearLoadout) {
  const weaponHands = loadout.hands.reduce((sum, row) => sum + (weaponById(row.templateId)?.hands ?? 0), 0);
  const shieldHands = loadout.shield?.equipped ? SHIELDS[loadout.shield.size].hands : 0;
  return weaponHands + shieldHands;
}

export function packSlots(loadout: GearLoadout) {
  let used = 0;
  const blocked: string[] = [];
  for (const item of loadout.pack) {
    if (item.slots == null) blocked.push(item.name);
    else used += item.slots;
  }
  return { used, max: BACKPACK_SLOTS, blocked, over: used > BACKPACK_SLOTS };
}

export function canPack(loadout: GearLoadout, item: PackItem) {
  if (item.slots == null) return { ok: false as const, reason: "尺寸還沒確認，不替它設定 Slot。" };
  const next = packSlots({ ...loadout, pack: [...loadout.pack, item] });
  if (next.over) return { ok: false as const, reason: "背包只有 10 Slot。" };
  return { ok: true as const, reason: "" };
}

export function claimIssued(ownership: GearOwnership) {
  if (ownership === "issued") return { ok: false as const, reason: "組織配發裝備不能自動改成私人資產。" };
  return { ok: true as const, reason: "" };
}

export function setArmorGroups(armor: WornArmor, groups: ArmorGroups, inCombat: boolean) {
  if (armor.allocationConfirmed) return { ok: false as const, armor, reason: "護甲分配已確認。" };
  if (inCombat) return { ok: false as const, armor, reason: "戰鬥中不能重配 AP。" };
  const check = allocationOk(armor.ap, groups);
  if (!check.ok) return { ok: false as const, armor, reason: check.reason };
  return { ok: true as const, armor: { ...armor, groups, allocationConfirmed: true }, reason: "" };
}

export function starterGear(): GearLoadout {
  return { ...emptyLoadout(), hands: [heldWeapon("fists", "fists")] };
}

export function heldWeapon(templateId: string, id: string) {
  const template = weaponById(templateId);
  return {
    id,
    templateId,
    quality: "standard" as const,
    durability: template?.kind === "unarmed" ? 0 : qualityMaxDurability("standard") ?? 10,
    ownership: "personal" as const,
    hold: "allowed" as const,
    carry: "allowed" as const,
    use: "allowed" as const,
  };
}

export function emptyLoadout(): GearLoadout {
  return { model: GEAR_MODEL, inCombat: false, armor: null, shield: null, hands: [], pack: [], storage: [] };
}

export function legacyGearAdvice(character: Character) {
  const weapons = (character.weapons ?? []).filter((row) => row.name?.trim());
  const armors = (character.armors ?? []).filter((row) => row.name?.trim());
  return {
    convert: false,
    weapons: weapons.map((row: Weapon) => ({
      name: row.name,
      damage: row.damage,
      note: /d\d/i.test(String(row.damage ?? ""))
        ? "舊卡的傷害骰保留。新武器模型不用骰，也不把這件自動改掉。"
        : "舊武器欄保留，不自動套成 V6。",
    })),
    armors: armors.map((row) => ({
      name: row.name,
      armor: row.armor,
      slot: row.slot ?? "body",
      note: "舊護甲或盾的數字保留。不自動換成 AP 或盾牌 V7，也不把新舊懲罰加在一起。",
    })),
    pack: "不自動替舊卡填 10 Slot。未知尺寸維持未確認。",
  };
}

export const LEGALITY_TEXT: Record<Legality, string> = {
  L0: "合法。一般商店及合理攜帶。",
  L1: "需要解釋。可合法持有；攜帶須合理用途。",
  L2: "高度限制。特定用途或許可；公共場所嚴格限制。",
  L3: "管制武器。特別許可、職務配發及任務授權。估值不是一般商店售價。",
  L4: "軍用限制。軍方或特殊行動授權。估值不是一般商店售價。",
};
