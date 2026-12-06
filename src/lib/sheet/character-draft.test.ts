import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyLifeDefaults, draftSheetUpdates, parseCharacterDraft } from "./character-draft.ts";

const SAMPLE = `你要決定的是
1. 階層: 山民
2。 身高 : 180cm
3。 體型 : 高大肥
4。 2個性格 （例如有責任心, 喜歡笑 etc）: 傲慢，厭蠢（愛吐槽）
5。 邪惡
6。 灰色
7。 逃離大山，完成成人禮
8。 名字:亞歷斯
9。 性別: 男
屬性 1.體術 2.感知
最強技能 1.近戰格鬥 2.危機感知
最弱. 閱讀氣氛
id。alex
職業。靈探
隸屬。黑貓偵探社`;

describe("character draft", () => {
  it("reads the creation note", () => {
    const draft = parseCharacterDraft(SAMPLE);
    assert.equal(draft.sheetName, "alex-01");
    assert.equal(draft.name, "亞歷斯");
    assert.equal(draft.gender, "男");
    assert.equal(draft.height, "180cm");
    assert.equal(draft.physique, "高大肥");
    assert.equal(draft.origin, "山民");
    assert.deepEqual(draft.traits, ["傲慢", "厭蠢（愛吐槽）"]);
    assert.equal(draft.alignment, "邪惡");
    assert.equal(draft.legality, "灰色地帶");
    assert.equal(draft.bio, "逃離大山，完成成人禮");
    assert.deepEqual(draft.attributes, ["體術", "感知"]);
    assert.deepEqual(draft.bestSkills, ["近戰格鬥", "危險/預感"]);
    assert.equal(draft.worstSkill, "閱讀氣氛");
    assert.equal(draft.occupation, "靈探");
    assert.equal(draft.affiliation, "黑貓偵探社");
    const updates = draftSheetUpdates(draft);
    const body = updates.find((item) => item.find === "ATTRIBUTES" && item.rowOffset === 1 && item.col === 3);
    const mind = updates.find((item) => item.find === "ATTRIBUTES" && item.rowOffset === 5 && item.col === 3);
    const agile = updates.find((item) => item.find === "ATTRIBUTES" && item.rowOffset === 3 && item.col === 3);
    assert.equal(body?.value, 4);
    assert.equal(mind?.value, 3);
    assert.equal(agile?.value, 2);
    assert.equal(updates.some((item) => item.col === 6), false);
    assert.equal(updates.find((item) => item.findList?.includes("强項1"))?.value, "近戰格鬥");
    assert.equal(updates.find((item) => item.findList?.includes("弱點1"))?.colOffset, 2);
    const tight = parseCharacterDraft("屬性1.體術 2.感知 3.知識\n名字:甲\nid。a");
    assert.deepEqual(tight.attributes, ["體術", "感知", "知識"]);
    const threeUpdates = draftSheetUpdates(tight);
    assert.equal(threeUpdates.find((item) => item.rowOffset === 1 && item.col === 3)?.value, 5);
    assert.equal(threeUpdates.find((item) => item.rowOffset === 5 && item.col === 3)?.value, 4);
    assert.equal(threeUpdates.find((item) => item.rowOffset === 9 && item.col === 3)?.value, 3);
    assert.equal(updates.find((item) => item.cell === "E10")?.value, "=N40");
    assert.equal(updates.find((item) => item.cell === "G10")?.value, "=L40");
    assert.equal(updates.find((item) => item.findList?.includes("現在生命"))?.value, "=Q6");
    assert.equal(updates.find((item) => item.findList?.includes("現在能量"))?.value, "=Q8");
    const noble = applyLifeDefaults({ ...draft, occupation: "學生", origin: "貴族" });
    assert.equal(noble.age, "16");
    assert.equal(noble.wealth, "大量負債");
    const rich = applyLifeDefaults({ ...draft, occupation: "學生", origin: "富人" });
    assert.equal(rich.age, "18");
    assert.equal(rich.wealth, "一般資產");
    const other = applyLifeDefaults({ ...draft, occupation: "學生", origin: "山民" });
    assert.equal(other.age, "19");
    const officer = applyLifeDefaults({ ...draft, occupation: "靈探", origin: "平民" });
    assert.equal(officer.age, "27");
    assert.equal(officer.wealth, "有點資產");
    const dawn = parseCharacterDraft(`1. 階層： 菁英
2. \u2060身高： 180cm
3. \u2060體型： 高大
4. \u2060性格： 毒舌 好奇心旺盛
5. \u2060中立
6. \u2060灰色
7. \u2060父母都是學者，但自己的學識相對普通，比較偏向戰鬥
8. \u2060晨曦
9. \u2060男
最強屬性：力量
第二強屬性：智力
最強技能： 近戰 \u95b2讀
最垃圾技能：騙術`);
    assert.equal(dawn.name, "晨曦");
    assert.equal(dawn.sheetName, "晨曦-01");
    assert.equal(dawn.gender, "男");
    assert.equal(dawn.origin, "菁英");
    assert.equal(dawn.height, "180cm");
    assert.equal(dawn.physique, "高大");
    assert.deepEqual(dawn.traits, ["毒舌", "好奇心旺盛"]);
    assert.equal(dawn.alignment, "中立");
    assert.equal(dawn.legality, "灰色地帶");
    assert.equal(dawn.bio, "父母都是學者，但自己的學識相對普通，比較偏向戰鬥");
    assert.deepEqual(dawn.attributes, ["體術", "知識"]);
    assert.deepEqual(dawn.bestSkills, ["近戰格鬥", "閱讀氣氛"]);
    assert.equal(dawn.worstSkill, "騙術/表演");
    const social = parseCharacterDraft("名字:甲\nid。a\n最強屬性，1. 社交，2.靈巧\n最垃圾技能，法律");
    assert.deepEqual(social.attributes, ["社交", "靈巧"]);
    assert.equal(social.worstSkill, "法律/科技");
    const ivu = parseCharacterDraft(`階層：貧民
身高：1米99
體型：龐形巨物
性格：中意哂命、仆街一個（同無職轉生隻基斯一樣）
中立
灰色
一個披着狼皮既白紙羊仔（中意威黎威去，實際係為左生存唔受其他人功擊自己）加陰陽人（可以自我繁殖）
名字。Ivu
女性
id。new
屬性：1.知識 2.靈巧
最強技能：1.傳聞 2.反應
最垃圾：近戰格鬥`);
    assert.equal(ivu.name, "Ivu");
    assert.equal(ivu.sheetName, "new-01");
    assert.equal(ivu.gender, "女性");
    assert.equal(ivu.origin, "貧民");
    assert.equal(ivu.height, "1米99");
    assert.equal(ivu.physique, "龐形巨物");
    assert.deepEqual(ivu.traits, ["中意哂命", "仆街一個（同無職轉生隻基斯一樣）"]);
    assert.equal(ivu.alignment, "中立");
    assert.equal(ivu.legality, "灰色地帶");
    assert.match(ivu.bio, /^一個披着狼皮/);
    assert.deepEqual(ivu.attributes, ["知識", "靈巧"]);
    assert.deepEqual(ivu.bestSkills, ["勢力/傳聞", "閃避/反應"]);
    assert.equal(ivu.worstSkill, "近戰格鬥");
    const numbered = parseCharacterDraft(`1. 階層
平民
2. 170
3. 普通偏瘦
4. 大膽, 愛冒險
5. 善良
6. 不守法
7. 因為深愛冒險, 而又識D術式, 所以就開始左靈探之路
8. 斯維卡
9. 男
最強技能. 危險/感知 + 直覺/預感
最弱技能. 巧手/喬裝
最強屬性.     靈巧
第2強屬性.   精神
id。成`);
    assert.equal(numbered.origin, "平民");
    assert.equal(numbered.height, "170cm");
    assert.equal(numbered.physique, "普通偏瘦");
    assert.deepEqual(numbered.traits, ["大膽", "愛冒險"]);
    assert.equal(numbered.alignment, "善良");
    assert.equal(numbered.legality, "不守法");
    assert.match(numbered.bio, /^因為深愛冒險/);
    assert.equal(numbered.name, "斯維卡");
    assert.equal(numbered.gender, "男");
    assert.equal(numbered.sheetName, "成-01");
    assert.deepEqual(numbered.attributes, ["靈巧", "精神"]);
    assert.deepEqual(numbered.bestSkills, ["危險/預感", "直覺/回憶"]);
    assert.equal(numbered.worstSkill, "巧手/喬裝");
    const knight = parseCharacterDraft(`1. 階層
（軍戶）軍人家庭孤兒
2。 身高 170cm
3。 體型 中等偏瘦
4。 2個性格 （例如有責任心, 喜歡笑 etc）
沉默寡言，外冷內熱
5。 善良/中立/邪惡 中立
6。 守法/灰色/不守法 灰色
7。 一個簡單背景介紹自己
有記憶起已跟舅舅一起生活，從小學習防身術，對機關類有濃厚興趣。
8。 名字 KNight
9。 性別 男`);
    assert.equal(knight.origin, "軍戶");
    assert.equal(knight.height, "170cm");
    assert.equal(knight.physique, "中等偏瘦");
    assert.deepEqual(knight.traits, ["沉默寡言", "外冷內熱"]);
    assert.equal(knight.alignment, "中立");
    assert.equal(knight.legality, "灰色地帶");
    assert.match(knight.bio, /^有記憶起已跟舅舅/);
    assert.equal(knight.name, "KNight");
    assert.equal(knight.sheetName, "KNight-01");
    assert.equal(knight.gender, "男");
    assert.equal(parseCharacterDraft("1. 階層\n軍人家庭孤兒\n8。 名字 甲").origin, "軍戶");
    assert.equal(parseCharacterDraft("1. 階層: 精英\n8。 名字 乙").origin, "菁英");
    const counted = parseCharacterDraft("名字:甲\nid。a\n2強 分析 抵抗\n1弱 安撫");
    assert.deepEqual(counted.bestSkills, ["分析/道理", "專注/抵抗"]);
    assert.equal(counted.worstSkill, "安撫/激勵");
  });
});
