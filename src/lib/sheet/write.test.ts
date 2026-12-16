import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "./gviz.ts";
import { parseCharacter, ensureCharacter, mergeAttributeRows } from "./parse.ts";
import { diffUpdates, resourceUpdate } from "./write.ts";

const MAVIS_HEAD = `"","瓦倫卡  | City of Velenka"
"","人中之龍","","","","","","","力大無窮","","","","","","受異性歡迎"
"","角色資料","","","","","","","","","","","","","❤️最大生命","","6","","❤️現在生命","","2"
"","火龍果","","","","","","","","","","","","","Min","","","","","","Max"
"","20","男","","非常大隻","","190cm","","","","","","","","✨最大能量","","5","","✨現在能量","","1"
"","學生"
"","正義","愛面子","","易怒","","熱情","","","","","","","","🧠最大壓力","","4","","🧠現在壓力","","2"
"","學院"
"","平民","善良","","灰色地帶","","負資產","","","","","","","","⛨總護甲","","0","","👟跳躍力","","1"
"","簡介","","","","","","","","","","","","","👑最大領導","","1","","👑現在領導","","1"
"","","","","","","","","","","","","","","屬性 ATTRIBUTES"
"","強悍魁梧","4","","💪體術","4"
"","武器 WEAPONS"
"","武器"
"","拳脚"
"","術式 SPELLS"
`;

describe("character sheet writes", () => {
  it("writes hp next to 現在生命 instead of hardcoded Q6/U6", () => {
    const character = parseCharacter("mavis", parseCsv(MAVIS_HEAD));
    assert.equal(character.hp.current, 2);
    const next = {
      ...character,
      hp: { ...character.hp, current: 1 },
      name: "火龍果改",
    };
    const updates = diffUpdates(character, next);
    assert.equal(
      updates.some((u) => u.cell === "Q6" || u.cell === "U6"),
      false,
    );
    const hp = updates.find((u) => u.findList?.includes("現在生命"));
    assert.ok(hp);
    assert.equal(hp.afterLabel, true);
    assert.equal(hp.value, 1);
    const name = updates.find((u) => u.find === "角色資料" && u.rowOffset === 1);
    assert.ok(name);
    assert.equal(name.value, "火龍果改");
  });

  it("resourceUpdate targets the printed label", () => {
    const u = resourceUpdate("stress", "current", 3);
    assert.deepEqual(u.findList, ["現在壓力", "現在意志"]);
    assert.equal(u.afterLabel, true);
    assert.equal(u.value, 3);
  });

  it("pulls 領導 知識點 先攻 from sheet labels", () => {
    const grid = parseCsv(`${MAVIS_HEAD}
"","","","","","","","","","","","","","","知識點","","1","","先攻","","2"
`);
    const character = parseCharacter("mavis", grid);
    assert.equal(character.leadership.label, "領導");
    assert.equal(character.leadership.current, 1);
    assert.equal(character.leadership.max, 1);
    assert.equal(character.knowledge.current, 1);
    assert.equal(character.knowledge.max, 1);
    assert.equal(character.initiative, 2);
  });

  it("pulls 知識點最大 現在知識點 and bottom 先攻", () => {
    const grid = parseCsv(`${MAVIS_HEAD}
"","","","","","","","","","","","","","","知識點最大","","3","","現在知識點","","1"
"屬性 ATTRIBUTES"
""
""
""
""
""
""
"","先攻","5"
`);
    const character = parseCharacter("mavis", grid);
    assert.equal(character.knowledge.max, 3);
    assert.equal(character.knowledge.current, 1);
    assert.equal(character.initiative, 5);
  });

  it("reads sheet relationship columns and ignores 先攻 under the table", () => {
    const grid = parseCsv(`${MAVIS_HEAD}
"","人際關係 RELATIONSHIPS"
"","名稱","","關係","","等級","","描述","","","","","","","","效果"
"","Linda & Herman","","從屬","","1","","被你的美色誘惑"
"","先攻","2"
`);
    const character = parseCharacter("mavis", grid);
    assert.equal(character.relationships.length, 1);
    assert.equal(character.relationships[0]?.name, "Linda & Herman");
    assert.equal(character.relationships[0]?.relation, "從屬");
    assert.equal(character.relationships[0]?.level, "1");
    assert.equal(character.relationships[0]?.desc, "被你的美色誘惑");
    assert.equal(character.initiative, 2);
  });

  it("drops stored 先攻 rows from the relationship tab", () => {
    const live = ensureCharacter({
      tabId: "Amy-01",
      name: "Amy",
      relationships: [
        { name: "先攻", relation: "", level: "2", desc: "", effect: "" },
        { name: "Linda", relation: "朋友", level: "1", desc: "同學", effect: "" },
      ],
    } as never);
    assert.equal(live.relationships.length, 1);
    assert.equal(live.relationships[0]?.name, "Linda");
  });

  it("reads spells after a bio that mentions 術式", () => {
    const grid = parseCsv(`"","角色資料"
"","因為識D術式"
"","術式 SPELLS"
"","元素熟練","","4","❄️"
"","❄️","⭐ 0等級"
"","寒氣","自己的體溫降到最低"
"","冰塊","可以製作少量冰塊"
"","❄️","⭐ 1等級"
"","冰錮","遠距結冰"
`);
    const character = parseCharacter("成-02", grid);
    assert.equal(character.elementName, "冰");
    assert.deepEqual(character.cantrips.map((row) => row.name), ["寒氣", "冰塊"]);
    assert.deepEqual(character.spells.map((row) => row.name), ["冰錮"]);
  });
});

describe("attribute rows with spacer blanks", () => {
  it("keeps all six skills when blank rows sit between them", () => {
    const grid = parseCsv(`"","屬性 ATTRIBUTES","","","技能名稱 SKILLS"
"","強悍魁梧","4","","💪體術","4","","近戰格鬥","","","","運動/推拉","","","擒抱/控制","","","","防禦/承受"
"","","2","","","2"
"","身手敏捷","3","","⚡靈巧","3","","閃避/反應","","","","潛行/躲藏","","","巧手/喬裝","","","","射擊/投擲"
"","","2","","","2"
"","明察秋毫","2","","👁️感知","2","","搜查/痕跡","","","","觀察/聆聽","","","閱讀氣氛","","","","危險/感知"
"","","2","","","2"
"","平易近人","2","","🍷社交","2","","引導/交涉","","","","打動/領導","","","取悅/信任","","","","安撫/激勵"
"","博學多聞","2","","📜知識","2","","分析/道理","","","","法律/科技","","","","神秘/另類","","","","機械/科技"
"","心如止水","2","","🔮精神","2","","專注/抵抗","","","","直覺/回憶","","","","危險/預感","","","","情緒/自控"
"","武器 WEAPONS"
`);
    const character = parseCharacter("alex-01", grid);
    assert.deepEqual(
      character.attributes.map((row) => row.skillName),
      ["體術", "靈巧", "感知", "社交", "知識", "精神"],
    );
    const merged = mergeAttributeRows(
      [{ name: "強悍魁梧", value: 4, skillName: "體術", skillValue: 6, specialties: ["近戰格鬥"] }],
      character.attributes,
    );
    assert.equal(merged.length, 6);
    assert.equal(merged[0]?.skillValue, 6);
    assert.equal(merged[1]?.skillName, "靈巧");
  });
});
