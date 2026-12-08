import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { armorPenalty } from "./catalog.ts";
import { applyFormulaVitals } from "./vitals.ts";
import { ensureCharacter } from "./parse.ts";
import { skillTone, skillTotal } from "./skills.ts";
import {
  SHEET_LAB_ID,
  SHEET_LAB_OWNER,
  applySheetAction,
  attributeSkillPool,
  cardInitiative,
  cardJump,
  cardMovement,
  dodgeReactionModifier,
  freshSheetCharacter,
  partApOf,
  skillAdjust,
  tempForAttribute,
} from "./sheet-play.ts";
import { commitSheet, failNextSheetWrite, loadSheetLab, seedSheetLab } from "./sheet-lab-store.ts";

describe("sheet play on the card", () => {
  it("previews harm without writing and confirms once", () => {
    const card = freshSheetCharacter();
    const before = JSON.stringify(card);
    const action = { kind: "harm" as const, id: "harm-once-01", part: "torso" as const, damage: 4, pierce: 1, block: false };
    const preview = applySheetAction(card, action, {});
    assert.equal(JSON.stringify(card), before);
    assert.equal("error" in preview, false);
    if ("error" in preview) return;
    assert.equal(preview.character.hp.current, 8);
    assert.equal(preview.character.hp.max, 11);
    assert.equal(preview.character.parts?.torso, 4);
    assert.equal(preview.character.gear?.armor?.durability, 9);
    assert.equal(preview.character.energy.max, 6);
    assert.equal(preview.character.spells[0]?.name, "測試術");
    const again = applySheetAction(preview.character, action, preview.applied);
    assert.equal("replay" in again && again.replay, true);
    if ("character" in again) assert.equal(again.character.hp.current, preview.character.hp.current);
  });

  it("blocks with the shield, then leftover uses the same strike", () => {
    const card = freshSheetCharacter();
    card.gear!.shield!.equipped = true;
    const dealt = applySheetAction(card, { kind: "harm", id: "block-0001", part: "torso", damage: 8, pierce: 1, block: true }, {});
    assert.equal("error" in dealt, false);
    if ("error" in dealt) return;
    assert.equal(dealt.character.gear?.shield?.durability, 0);
    assert.equal(dealt.character.hp.current, 8);
    assert.equal(dealt.character.parts?.torso, 4);
    assert.equal(dealt.character.gear?.armor?.durability, 9);
    assert.equal(dealt.character.hp.max, 11);
  });

  it("does not wear armor when pierce removes the reduction", () => {
    const card = freshSheetCharacter();
    const dealt = applySheetAction(card, { kind: "harm", id: "pierce-full1", part: "torso", damage: 3, pierce: 2, block: false }, {});
    if ("error" in dealt) throw new Error(dealt.error);
    assert.equal(dealt.character.gear?.armor?.durability, 10);
    assert.equal(dealt.character.hp.current, 8);
  });

  it("records direct damage without armor, shield, or durability", () => {
    const card = freshSheetCharacter();
    const gear = JSON.stringify(card.gear);
    const dealt = applySheetAction(card, { kind: "direct", id: "direct-0001", part: "head", amount: 2 }, {});
    if ("error" in dealt) throw new Error(dealt.error);
    assert.equal(dealt.character.hp.current, 9);
    assert.equal(dealt.character.parts?.head, 1);
    assert.equal(JSON.stringify(dealt.character.gear), gear);
    assert.equal(dealt.character.hp.max, 11);
  });

  it("restores a part without raising total HP", () => {
    const card = freshSheetCharacter();
    card.hp = { ...card.hp, current: 9 };
    card.parts = { ...card.parts!, torso: 5 };
    const dealt = applySheetAction(card, { kind: "restore", id: "restore-001", part: "torso" }, {});
    if ("error" in dealt) throw new Error(dealt.error);
    assert.equal(dealt.character.parts?.torso, 6);
    assert.equal(dealt.character.hp.current, 9);
    assert.equal(dealt.character.hp.max, 11);
  });

  it("wears a weapon without an attack check and keeps it at zero", () => {
    let card = freshSheetCharacter();
    for (let i = 0; i < 10; i += 1) {
      const dealt = applySheetAction(card, { kind: "wear", id: `wear-${i}-xxxx`, handId: "lin-dagger" }, {});
      if ("error" in dealt) throw new Error(dealt.error);
      card = dealt.character;
    }
    assert.equal(card.gear?.hands.length, 1);
    assert.equal(card.gear?.hands[0]?.durability, 0);
    const stuck = applySheetAction(card, { kind: "wear", id: "wear-10-xxxx", handId: "lin-dagger" }, {});
    if ("error" in stuck) throw new Error(stuck.error);
    assert.equal(stuck.character.gear?.hands[0]?.durability, 0);
    assert.equal(stuck.character.gear?.hands.length, 1);
  });

  it("rejects an AP allocation past the group cap", () => {
    const card = freshSheetCharacter();
    const bad = applySheetAction(card, { kind: "allocate", id: "alloc-bad01", groups: { head: 3, torso: 1, hands: 0, feet: 0 } }, {});
    assert.equal("error" in bad, true);
    const ok = applySheetAction(card, { kind: "allocate", id: "alloc-ok001", groups: { head: 2, torso: 2, hands: 0, feet: 0 } }, {});
    if ("error" in ok) throw new Error(ok.error);
    assert.equal(ok.character.gear?.armor?.groups.head, 2);
    assert.equal(partApOf(ok.character).head, 2);
    assert.equal(partApOf(ok.character).lhand, 0);
    assert.equal(ok.character.hp.max, 11);
  });

  it("updates body and dex temp once and leaves max HP", () => {
    const card = freshSheetCharacter();
    assert.equal(armorPenalty(card.armors), -1);
    assert.equal(skillAdjust(card).mode, "gear");
    assert.equal(skillAdjust(card).body, 0);
    assert.equal(tempForAttribute(card, "體術"), 0);
    const worn = applySheetAction(card, { kind: "equip", id: "shield-on01", piece: "shield", equipped: true }, {});
    if ("error" in worn) throw new Error(worn.error);
    assert.equal(skillAdjust(worn.character).body, -2);
    assert.equal(skillAdjust(worn.character).dex, -2);
    assert.equal(skillAdjust(worn.character).legacy, -1);
    assert.equal(worn.character.hp.max, 11);
    assert.equal(worn.character.attributes.find((row) => row.name === "體術")?.value, 5);
    const heavier = applySheetAction(worn.character, { kind: "armor", id: "armor-ap06x", ap: 6 }, {});
    if ("error" in heavier) throw new Error(heavier.error);
    assert.equal(skillAdjust(heavier.character).body, -3);
    assert.equal(heavier.character.hp.max, 11);
    assert.equal(heavier.character.energy.max, 6);
  });

  it("reads every skill from the attribute column plus temp, not skillValue", () => {
    const card = freshSheetCharacter();
    const heavier = applySheetAction(card, { kind: "armor", id: "armor-ap06y", ap: 6 }, {});
    if ("error" in heavier) throw new Error(heavier.error);
    const worn = applySheetAction(heavier.character, { kind: "equip", id: "shield-on02", piece: "shield", equipped: true }, {});
    if ("error" in worn) throw new Error(worn.error);
    const lin = worn.character;
    assert.equal(tempForAttribute(lin, "體術"), -3);
    assert.equal(tempForAttribute(lin, "靈巧"), -3);
    assert.equal(tempForAttribute(lin, "感知"), 0);
    const expected = { 體術: 2, 靈巧: 1, 感知: 3, 社交: 3, 知識: 2, 精神: 1 };
    assert.equal(lin.attributes.length, 6);
    for (const attr of lin.attributes) {
      const pool = attributeSkillPool(lin, attr, -99);
      assert.equal(pool, expected[attr.name as keyof typeof expected], attr.name);
      assert.equal(attr.specialties.length, 4);
      for (const spec of attr.specialties) {
        const total = skillTotal(pool, skillTone(spec, lin));
        if (spec.includes("近戰")) assert.equal(total, 2);
        if (spec.includes("擒抱")) assert.equal(total, 5);
        if (spec.includes("閃避")) assert.equal(total, 1);
        if (spec.includes("勢力")) assert.equal(total, -1);
        if (spec.includes("搜查")) assert.equal(total, 3);
        if (spec.includes("取悅")) assert.equal(total, 3);
        if (spec.includes("專注")) assert.equal(total, 1);
      }
    }
    assert.equal(dodgeReactionModifier(lin), 1);
    assert.equal(cardInitiative(lin, -1, -2).value, 1);
    assert.equal(cardInitiative(lin, -1, -2).source, "dodge");
    assert.equal(cardMovement(lin).value, 1);
    assert.equal(cardMovement(lin).zone, true);
    assert.equal(cardJump(lin, -2, true), lin.jump);
    assert.equal(lin.hp.max, 11);
    assert.equal(lin.attributes.find((row) => row.name === "體術")?.value, 5);
    assert.equal(lin.attributes.find((row) => row.name === "體術")?.skillValue, 2);
    const offArmor = applySheetAction(lin, { kind: "equip", id: "armor-off01", piece: "armor", equipped: false }, {});
    if ("error" in offArmor) throw new Error(offArmor.error);
    assert.equal(tempForAttribute(offArmor.character, "體術"), -2);
    assert.equal(attributeSkillPool(offArmor.character, offArmor.character.attributes[0]!, 0), 3);
    assert.equal(dodgeReactionModifier(offArmor.character), 2);
    assert.equal(offArmor.character.hp.max, 11);
    assert.equal(offArmor.character.attributes[0]?.value, 5);
    const bare = applySheetAction(offArmor.character, { kind: "equip", id: "shield-off1", piece: "shield", equipped: false }, {});
    if ("error" in bare) throw new Error(bare.error);
    assert.equal(tempForAttribute(bare.character, "靈巧"), 0);
    assert.equal(attributeSkillPool(bare.character, bare.character.attributes[0]!, 0), 5);
    assert.equal(dodgeReactionModifier(bare.character), 4);
    assert.equal(bare.character.hp.max, 11);
    assert.equal(bare.character.energy.current, card.energy.current);
    assert.equal(bare.character.stress.max, card.stress.max);
  });

  it("keeps skillValue on an old card", () => {
    const old = ensureCharacter({
      tabId: "old-skills",
      name: "舊技能",
      vitalsFormula: 2,
      initiative: 4,
      move: 3,
      jump: 2,
      specialties: [],
      attributes: [
        { name: "體術", value: 5, skillName: "體術", skillValue: 2, specialties: ["近戰格鬥"] },
        { name: "靈巧", value: 4, skillName: "靈巧", skillValue: 3, specialties: ["閃避/反應"] },
      ],
      armors: [{ name: "皮甲", armor: "1", req: "-1", law: "", slot: "body" }],
    });
    const body = old.attributes[0]!;
    assert.equal(attributeSkillPool(old, body, -1), 1);
    assert.equal(dodgeReactionModifier(old), 2);
    assert.equal(cardInitiative(old, -1, 0).value, 3);
    assert.equal(cardInitiative(old, -1, 0).source, "legacy");
    assert.equal(cardMovement(old).value, 3);
    assert.equal(cardJump(old, -1, false), 1);
  });

  it("loads an old card without converting gear or stacking penalties", () => {
    const old = ensureCharacter({
      tabId: "old-card",
      name: "舊卡",
      vitalsFormula: 2,
      hp: { current: 7, max: 7, label: "生命" },
      weapons: [{ name: "舊槍", range: "", damage: "1d8", maxDamage: "8", req: "", law: "" }],
      armors: [{ name: "皮甲", armor: "1", req: "-1", law: "", slot: "body" }],
    });
    assert.equal(old.vitalsFormula, 2);
    assert.equal(old.gear, undefined);
    assert.equal(old.weapons[0]?.damage, "1d8");
    assert.equal(skillAdjust(old).mode, "legacy");
    assert.equal(skillAdjust(old).body, -1);
    const energy = applyFormulaVitals({ ...old, attributes: [{ name: "感知", value: 3, skillName: "感知", skillValue: 0, specialties: [] }] });
    assert.equal(energy.energy.max, 6);
  });

  it("refuses to turn issued gear into personal", () => {
    const card = freshSheetCharacter();
    const claimed = applySheetAction(card, { kind: "claim", id: "claim-radio", itemId: "radio" }, {});
    assert.equal("error" in claimed, true);
    if (!("error" in claimed)) return;
    assert.match(claimed.error, /組織配發/);
  });

  it("reaches HP 0 without deleting the card", () => {
    const card = freshSheetCharacter();
    const dealt = applySheetAction(card, { kind: "direct", id: "direct-zero1", part: "torso", amount: 11 }, {});
    if ("error" in dealt) throw new Error(dealt.error);
    assert.equal(dealt.character.hp.current, 0);
    assert.equal(dealt.character.tabId, SHEET_LAB_ID);
    assert.equal(dealt.character.gear?.hands.length, 1);
  });
});

describe("sheet lab file", { concurrency: 1 }, () => {
  async function file() {
    const dir = await mkdtemp(join(tmpdir(), "sheet-lab-"));
    return join(dir, "lab.json");
  }

  it("confirms, replays, and rejects a stale version without a partial write", async () => {
    const path = await file();
    const first = await commitSheet(path, "", false, SHEET_LAB_OWNER, {
      id: SHEET_LAB_ID,
      rev: 1,
      action: { kind: "direct", id: "lab-direct01", part: "torso", amount: 2 },
    });
    if (!("character" in first) || !first.character) throw new Error("missing");
    assert.equal(first.character.hp.current, 9);
    assert.equal(first.rev, 2);
    const replay = await commitSheet(path, "", false, SHEET_LAB_OWNER, {
      id: SHEET_LAB_ID,
      rev: 2,
      action: { kind: "direct", id: "lab-direct01", part: "torso", amount: 2 },
    });
    assert.equal("replay" in replay && replay.replay, true);
    if ("character" in replay && replay.character) assert.equal(replay.character.hp.current, 9);
    const stale = await commitSheet(path, "", false, SHEET_LAB_OWNER, {
      id: SHEET_LAB_ID,
      rev: 1,
      action: { kind: "direct", id: "lab-direct02", part: "head", amount: 1 },
    });
    assert.equal("error" in stale && stale.error?.includes("版本"), true);
    const saved = JSON.parse(await readFile(path, "utf8"));
    assert.equal(saved.cards[SHEET_LAB_ID].character.hp.current, 9);
    assert.equal(saved.cards[SHEET_LAB_ID].character.parts.head, seedSheetLab().cards[SHEET_LAB_ID].character.parts?.head);
    assert.equal(saved.cards[SHEET_LAB_ID].rev, 2);
  });

  it("rejects a stranger and leaves the file unchanged", async () => {
    const path = await file();
    await loadSheetLab(path);
    const before = await readFile(path, "utf8");
    const denied = await commitSheet(path, "someone-else", false, "", {
      id: SHEET_LAB_ID,
      rev: 1,
      action: { kind: "wear", id: "wear-stranger", handId: "lin-dagger" },
    });
    assert.equal("error" in denied && denied.error?.includes("主人"), true);
    assert.equal(await readFile(path, "utf8"), before);
  });

  it("lets a GM write and drops a failed write", async () => {
    const path = await file();
    await loadSheetLab(path);
    failNextSheetWrite();
    await assert.rejects(() => commitSheet(path, "", true, "", {
      id: SHEET_LAB_ID,
      rev: 1,
      action: { kind: "wear", id: "wear-gm-fail", handId: "lin-dagger" },
    }));
    const saved = JSON.parse(await readFile(path, "utf8"));
    assert.equal(saved.cards[SHEET_LAB_ID].character.gear.hands[0].durability, 10);
    assert.equal(saved.cards[SHEET_LAB_ID].rev, 1);
    const ok = await commitSheet(path, "", true, "", {
      id: SHEET_LAB_ID,
      rev: 1,
      action: { kind: "wear", id: "wear-gm-ok01", handId: "lin-dagger" },
    });
    if (!("character" in ok) || !ok.character) throw new Error("gm write");
    assert.equal(ok.character.gear?.hands[0]?.durability, 9);
  });
});
