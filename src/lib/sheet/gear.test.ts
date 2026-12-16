import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Character } from "./types.ts";
import {
  AMMO_SUPPLY_UNCONFIRMED,
  ARMOR_TABLE,
  BACKPACK_SLOTS,
  SHIELDS,
  WEAPONS,
  allocationOk,
  applyDurability,
  armorAttributeTemp,
  armorGroupCap,
  canPack,
  claimIssued,
  emptyLoadout,
  fieldRepair,
  gearTemps,
  hpAfterGearTemp,
  knownSlots,
  legacyGearAdvice,
  packSlots,
  qualityListPrice,
  qualityMaxDurability,
  repairCostShield,
  repairCostWeaponArmor,
  setArmorGroups,
  weaponById,
  weaponCategory,
  weaponMatchesLegality,
  WEAPON_CATEGORIES,
} from "./gear.ts";

describe("armor v4", () => {
  it("matches capacity, group cap, temp, price, and legality", () => {
    assert.equal(armorGroupCap(0), 0);
    assert.equal(armorAttributeTemp(0), 0);
    assert.equal(armorAttributeTemp(13), null);
    assert.deepEqual(Array.from({ length: 9 }, (_, i) => armorAttributeTemp(i + 1)), [0, 0, 0, -1, -1, -2, -2, -3, -3]);
    for (const row of ARMOR_TABLE) {
      assert.equal(armorGroupCap(row.ap), row.cap);
      assert.equal(armorAttributeTemp(row.ap), row.temp);
    }
    assert.equal(ARMOR_TABLE.map((row) => row.price).join(","), "50,120,250,400,650,1000,1500,2200,3200,4500,6500,9000");
    assert.equal(ARMOR_TABLE.map((row) => row.legality).join(","), "L0,L0,L0,L0,L1,L1,L2,L2,L3,L3,L4,L4");
    assert.equal(allocationOk(6, { head: 3, torso: 3, hands: 0, feet: 0 }).ok, true);
    assert.equal(allocationOk(6, { head: 4, torso: 3, hands: 0, feet: 0 }).ok, false);
    assert.equal(allocationOk(4, { head: 1, torso: 2, hands: 1, feet: 1 }).ok, false);
    const worn = {
      ap: 8,
      quality: "standard" as const,
      durability: 10,
      groups: { head: 1, torso: 4, hands: 2, feet: 1 },
      equipped: true,
      ownership: "personal" as const,
      hold: "allowed" as const,
      carry: "allowed" as const,
      use: "allowed" as const,
    };
    assert.equal(setArmorGroups(worn, { head: 2, torso: 2, hands: 2, feet: 2 }, true).ok, false);
    const confirmed = setArmorGroups(worn, { head: 2, torso: 2, hands: 2, feet: 2 }, false);
    assert.equal(confirmed.ok, true);
    assert.equal(confirmed.armor.allocationConfirmed, true);
    assert.equal(setArmorGroups(confirmed.armor, { head: 0, torso: 2, hands: 2, feet: 2 }, false).ok, false);
  });
});

describe("shields and quality", () => {
  it("uses fixed shield durability and quality only for price and weapon or armor durability", () => {
    assert.deepEqual(
      [SHIELDS.small.durability, SHIELDS.medium.durability, SHIELDS.large.durability],
      [2, 4, 6],
    );
    assert.deepEqual([SHIELDS.small.temp, SHIELDS.medium.temp, SHIELDS.large.temp], [-1, -2, -3]);
    assert.equal(qualityMaxDurability("poor"), 5);
    assert.equal(qualityMaxDurability("standard"), 10);
    assert.equal(qualityMaxDurability("fine"), 15);
    assert.equal(qualityMaxDurability("professional"), 20);
    assert.equal(qualityMaxDurability("special"), null);
    assert.equal(qualityListPrice(1000, "poor"), 500);
    assert.equal(qualityListPrice(1000, "fine"), 2000);
    assert.equal(qualityListPrice(1000, "professional"), 4000);
    assert.equal(qualityListPrice(1000, "special"), null);
    const pistol = weaponById("pistol");
    assert.equal(pistol?.damage, 2);
    assert.equal(pistol?.pierce, 1);
    assert.equal(qualityListPrice(pistol?.listPrice ?? 0, "fine"), 4000);
    assert.equal(pistol?.shop, false);
    assert.equal(weaponById("smg")?.attacks, 3);
    assert.equal(weaponById("mg")?.attacks, 2);
    assert.equal(WEAPONS.some((row) => /d\d/i.test(String(row.damage))), false);
    assert.equal(weaponById("rifle")?.legality, "L3-L4");
    assert.equal(weaponById("rifle")?.shop, false);
  });
});

describe("durability and repair", () => {
  it("keeps a broken item and rounds repair fees up from the ordinary price", () => {
    const broken = applyDurability(1, 10, -5);
    assert.equal(broken.current, 0);
    assert.equal(broken.active, false);
    assert.equal(broken.removed, false);
    assert.equal(repairCostWeaponArmor(1000, 5), 100);
    assert.equal(repairCostWeaponArmor(2000, 5), 200);
    assert.equal(repairCostShield(350, 4, 4), 70);
    assert.equal(repairCostShield(350, 1, 4), 18);
    const patched = fieldRepair(3, 10, "success", false);
    assert.equal(patched.current, 5);
    assert.equal(fieldRepair(3, 10, "fail", false).current, 3);
    assert.equal(fieldRepair(9, 10, "excellent", false).current, 10);
    assert.match(fieldRepair(1, 10, "success", true).note, /一次/);
  });
});

describe("weapon categories", () => {
  it("splits the list into the five play categories and leaves fists out", () => {
    const grouped = new Map<string, string[]>();
    for (const row of WEAPONS) {
      const category = weaponCategory(row);
      if (!category) {
        assert.equal(row.id, "fists");
        continue;
      }
      grouped.set(category, [...(grouped.get(category) ?? []), row.name]);
    }
    assert.deepEqual([...grouped.keys()], [...WEAPON_CATEGORIES]);
    assert.deepEqual(grouped.get("單手近戰"), ["皮帶", "萬用刀", "匕首", "木棒", "金屬棒", "錘子", "短劍"]);
    assert.deepEqual(grouped.get("雙手近戰"), ["大刀", "大錘", "長棍", "長矛"]);
    assert.deepEqual(grouped.get("投擲／氣槍"), ["投擲武器", "氣槍"]);
    assert.deepEqual(grouped.get("弓弩"), ["弓", "弩"]);
    assert.deepEqual(grouped.get("槍械"), ["手槍", "衝鋒槍", "散彈槍", "步槍", "精準步槍", "機關槍"]);
    assert.equal(weaponMatchesLegality(weaponById("rifle")!, "L3"), true);
    assert.equal(weaponMatchesLegality(weaponById("rifle")!, "L4"), true);
    assert.equal(weaponMatchesLegality(weaponById("rifle")!, "L2"), false);
    assert.equal(weaponMatchesLegality(weaponById("belt")!, "L0"), true);
  });
});

describe("backpack, legality, and old cards", () => {
  it("counts ten slots, skips worn gear, and does not invent a size or seize issued gear", () => {
    assert.equal(BACKPACK_SLOTS, 10);
    assert.equal(knownSlots("繩索"), 1);
    assert.equal(knownSlots("未知藥瓶"), null);
    const loadout = emptyLoadout();
    loadout.armor = {
      ap: 6,
      quality: "standard",
      durability: 10,
      groups: { head: 3, torso: 3, hands: 0, feet: 0 },
      equipped: true,
      ownership: "issued",
      hold: "allowed",
      carry: "denied",
      use: "allowed",
    };
    loadout.shield = { size: "medium", durability: 4, equipped: true, ownership: "personal", hold: "allowed", carry: "allowed", use: "unset" };
    loadout.hands = [
      { id: "h1", templateId: "dagger", quality: "standard", durability: 10, ownership: "personal", hold: "allowed", carry: "allowed", use: "allowed" },
    ];
    assert.equal(packSlots(loadout).used, 0);
    assert.equal(gearTemps(loadout).body, -2 + -2);
    assert.equal(hpAfterGearTemp(5, loadout).maxHp, 11);
    assert.equal(claimIssued("issued").ok, false);
    const spare = { id: "p1", name: "備用單手武器", slots: knownSlots("備用單手武器"), ownership: "personal" as const };
    assert.equal(canPack(loadout, spare).ok, true);
    const unknown = { id: "p2", name: "未知藥瓶", slots: knownSlots("未知藥瓶"), ownership: "personal" as const };
    assert.equal(canPack(loadout, unknown).ok, false);
    const stuffed = { ...loadout, pack: Array.from({ length: 11 }, (_, index) => ({ id: String(index), name: "電筒", slots: 1, ownership: "personal" as const })) };
    assert.equal(packSlots(stuffed).over, true);
    const card = {
      tabId: "old",
      name: "舊",
      weapons: [{ name: "舊槍", range: "近", damage: "1d8", maxDamage: "8", req: "", law: "" }],
      armors: [{ name: "舊甲", armor: "4", req: "-2", law: "", slot: "body" }],
      hp: { current: 6, max: 6, label: "生命" },
      energy: { current: 5, max: 5, label: "能量" },
    } as Character;
    const before = JSON.stringify(card);
    const advice = legacyGearAdvice(card);
    assert.equal(JSON.stringify(card), before);
    assert.equal(advice.convert, false);
    assert.match(advice.weapons[0]?.note ?? "", /傷害骰/);
    assert.match(advice.armors[0]?.note ?? "", /不自動/);
    assert.equal(AMMO_SUPPLY_UNCONFIRMED[0]?.name, "投擲／氣槍");
    assert.equal(WEAPONS.some((row) => row.name.includes("補給")), false);
  });
});
