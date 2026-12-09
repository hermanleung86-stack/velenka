import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commitCombatMigration, previewCombatMigration } from "./combat-migrate.ts";
import { ensureCharacter } from "./parse.ts";

function oldCard() {
  return ensureCharacter({
    tabId: "lin",
    name: "林測",
    vitalsFormula: 2,
    wealth: "有點資產",
    move: 4,
    initiative: 2,
    hp: { current: 4, max: 6, label: "生命" },
    energy: { current: 2, max: 7, label: "能量" },
    stress: { current: 3, max: 5, label: "壓力" },
    attributes: [
      { name: "體術", skillName: "體術", value: 5, skillValue: 2, specialties: ["近戰格鬥"] },
      { name: "靈巧", skillName: "靈巧", value: 2, skillValue: 2, specialties: ["閃避/反應"] },
    ],
    specialties: [{ label: "專長1", value: "近戰格鬥" }],
    spells: [{ name: "測試術", rank: "初階", cost: 1, effect: "留着" }],
    weapons: [{ name: "舊匕首", damage: "1d6" }],
    armors: [{ name: "舊皮甲", armor: 2, slot: "body" }],
    items: ["學生證"],
  });
}

describe("combat migration", () => {
  it("previews the new numbers and does not invent a weapon", () => {
    const card = oldCard();
    const preview = previewCombatMigration(card);
    assert.equal(JSON.stringify(card.hp), JSON.stringify(oldCard().hp));
    assert.equal(preview.newMax, 11);
    assert.equal(preview.suggestedCurrent, 9);
    assert.equal(preview.skills[0]?.base, 5);
    assert.equal(preview.skills[0]?.oldSkill, 2);
    assert.equal(preview.moveNext, "1 Zone");
    assert.equal(preview.unmapped.some((row) => row.name === "舊匕首"), true);
    assert.equal(card.gear, undefined);
  });

  it("keeps identity and does not map gear until the GM names a catalog weapon", () => {
    const card = oldCard();
    const moved = commitCombatMigration(card);
    assert.equal(moved.applied, true);
    assert.equal(moved.character.hp.max, 11);
    assert.equal(moved.character.hp.current, 9);
    assert.equal(moved.character.energy.current, 2);
    assert.equal(moved.character.stress.current, 3);
    assert.equal(moved.character.wealth, "有點資產");
    assert.equal(moved.character.spells[0]?.name, "測試術");
    assert.equal(moved.character.attributes[0]?.value, 5);
    assert.equal(moved.character.attributes[0]?.skillValue, 2);
    assert.equal(moved.character.specialties[0]?.value, "近戰格鬥");
    assert.equal(moved.character.weapons[0]?.name, "舊匕首");
    assert.equal(moved.character.gear?.hands.some((row) => row.templateId === "dagger"), false);
    assert.equal(moved.character.gear?.armor, null);
    assert.equal(moved.character.parts?.torso, moved.character.parts?.torso);
    const again = commitCombatMigration(moved.character);
    assert.equal(again.applied, false);
    assert.equal(again.character.hp.current, 9);
  });

  it("maps only a catalog weapon the GM selected for that old name", () => {
    const card = oldCard();
    const missed = commitCombatMigration(card, { gear: { weapons: [{ name: "不存在", templateId: "dagger" }] } });
    assert.equal(missed.character.gear?.hands.some((row) => row.templateId === "dagger"), false);
    assert.equal(missed.gearNotes.some((line) => line.includes("不在")), true);
    const mapped = commitCombatMigration(card, { gear: { weapons: [{ name: "舊匕首", templateId: "dagger" }], armorAp: 6, shield: "medium" } });
    assert.equal(mapped.character.gear?.hands.some((row) => row.templateId === "dagger"), true);
    assert.equal(mapped.character.gear?.armor?.ap, 6);
    assert.equal(mapped.character.gear?.shield?.size, "medium");
    assert.equal(mapped.character.weapons[0]?.name, "舊匕首");
    assert.equal(mapped.character.energy.max, 7);
  });
});
