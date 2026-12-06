import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "./gviz.ts";
import { parseCharacter } from "./parse.ts";
import { applyElement, findElement } from "./elements.ts";
import { diffUpdates } from "./write.ts";

describe("element schools", () => {
  it("maps aliases and icons onto the skill-table name", () => {
    assert.equal(findElement("雷")?.name, "電");
    assert.equal(findElement("🧪")?.name, "毒");
    assert.equal(findElement("機械")?.icon, "🤖");
  });

  it("replaces spells and the element temperament", () => {
    const prev = parseCharacter(
      "mavis",
      parseCsv(`"","角色資料"
"","術式 SPELLS"
"","元素熟練","","4","❄️","","冰"`),
    );
    const next = applyElement(
      {
        ...prev,
        elementProficiency: 4,
        traits: ["開朗", "外向", "冷酷", "冷靜"],
        personality: ["冷靜", "冷酷"],
      },
      "火",
    );
    assert.equal(next.elementName, "火");
    assert.equal(next.elementIcon, "🔥");
    assert.equal(next.elementProficiency, 4);
    assert.deepEqual(next.cantrips.map((row) => row.name), ["火苗", "溫熱"]);
    assert.deepEqual(
      next.spells.map((row) => row.name),
      ["閃焰", "熱觸", "噴射", "熱感"],
    );
    assert.equal(next.spells[0]?.quickEffect, "dc-5");
    assert.deepEqual(next.traits.slice(0, 4), ["開朗", "外向", "易怒", "熱情"]);
    assert.deepEqual(next.personality, ["熱情", "易怒"]);

    const updates = diffUpdates(prev, next);
    assert.equal(
      updates.some((row) => row.find === "SPELLS" && row.col === 6 && row.value === "火"),
      true,
    );
    assert.equal(
      updates.some((row) => row.find === "SPELLS" && (row.rowOffset ?? 0) >= 3),
      false,
    );
    assert.equal(
      updates.some((row) => row.find === "角色資料" && (row.col === 5 || row.col === 7)),
      false,
    );
  });
});
