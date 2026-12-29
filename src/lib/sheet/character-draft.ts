import type { SheetUpdate } from "./write.ts";
import { toPhysique } from "./physique.ts";

export type CharacterDraft = {
  sheetName: string;
  name: string;
  gender: string;
  age: string;
  height: string;
  physique: string;
  origin: string;
  alignment: string;
  legality: string;
  occupation: string;
  affiliation: string;
  wealth: string;
  bio: string;
  traits: string[];
  attributes: string[];
  /** Explicit six-attribute scores from the new creation flow. */
  attributeScores?: Partial<Record<"體術" | "靈巧" | "感知" | "社交" | "知識" | "精神", number>>;
  bestSkills: string[];
  worstSkill: string;
};

const ALIGNMENT = /^(善良|邪惡|邪恶|中立|混亂|混乱|守序|守序善良|守序邪惡|混亂善良|混亂邪惡)$/;
const LEGALITY = /^(灰色|灰|守法|合法|不守法|違法|违法|灰色地帶|灰色地带)$/;
const GENDER = /^(男|女|其他|不明|男性|女性|男生|女生)$/;

function sheetNameFor(id: string) {
  const raw = id.trim();
  if (!raw) return "";
  return /-\d+$/.test(raw) ? raw : `${raw}-01`;
}

function legalityOf(value: string) {
  const v = value.trim();
  if (v === "灰色" || v === "灰") return "灰色地帶";
  if (v === "合法") return "守法";
  return v;
}

function plain(value: string) {
  return value.replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim();
}

function listItems(value: string) {
  const text = plain(value);
  const numbered = text
    .split(/\d+\s*[.。、．]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (numbered.length > 1 || /^\d/.test(text)) return numbered;
  return text
    .split(/[，,、\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function splitLabel(line: string): { label: string; value: string } {
  const cleaned = plain(line).replace(/^\d+\s*[.。、．]\s*/, "").trim();
  const colon = cleaned.search(/[:：]/);
  if (colon >= 0) {
    return {
      label: cleaned.slice(0, colon).trim(),
      value: cleaned.slice(colon + 1).trim(),
    };
  }
  const role = cleaned.match(
    /^(職業|职业|隸屬|隶属|所屬|所属|單位|单位|組織|组织)(?:是|為|为)?\s*[.。．]?\s*(.*)$/,
  );
  if (role) return { label: role[1] ?? "", value: (role[2] ?? "").trim() };
  const dotted = cleaned.match(/^(最垃圾|最差|最弱|弱點|名字|姓名|性別|性别|id|ID|編號)\s*[.。．]\s*(.+)$/i);
  if (dotted?.[1] && dotted[2]) return { label: dotted[1], value: dotted[2].trim() };
  const head = cleaned.match(/^(屬性|最強技能|技能|最弱)\s*[:：.，,]?\s*(.+)$/);
  if (head?.[1] && head[2]) return { label: head[1], value: head[2].trim() };
  const lead = cleaned.match(
    /^(最強屬性|第二強屬性|第三強屬性|最高屬性|最高|第一|第二|第三|最垃圾技能|最差技能|最弱技能|弱點)\s*[，,]\s*(.+)$/,
  );
  if (lead?.[1] && lead[2]) return { label: lead[1], value: lead[2].trim() };
  const dottedTitle = cleaned.match(
    /^(最強屬性|第\s*[0-9一二三]\s*強屬性|第二強屬性|第三強屬性|最高屬性|最強技能|最弱技能|最垃圾技能|最差技能|最垃圾|最弱)\s*[.。．:：]\s*(.+)$/,
  );
  if (dottedTitle?.[1] && dottedTitle[2]) return { label: dottedTitle[1], value: dottedTitle[2].trim() };
  return { label: "", value: cleaned };
}

function blankDraft(): CharacterDraft {
  return {
    sheetName: "",
    name: "",
    gender: "",
    age: "",
    height: "",
    physique: "",
    origin: "",
    alignment: "",
    legality: "",
    occupation: "",
    affiliation: "",
    wealth: "",
    bio: "",
    traits: [],
    attributes: [],
    bestSkills: [],
    worstSkill: "",
  };
}

export function parseCharacterDraft(raw: string): CharacterDraft {
  const draft = blankDraft();
  let pending = 0;
  for (const line of raw.split(/\r?\n/)) {
    const text = plain(line);
    if (!text || /^你要決定的是/.test(text)) continue;
    if (readSkillCount(draft, text)) {
      pending = 0;
      continue;
    }
    const index = Number(text.match(/^(\d+)\s*[.。、．]/)?.[1] ?? 0);
    const body = text.replace(/^\d+\s*[.。、．]\s*/, "");
    if (!index && pending) {
      applySlot(draft, pending, text);
      pending = 0;
      continue;
    }
    if (index >= 1 && index <= 9) {
      const cleaned = fieldBody(index, body);
      if (!cleaned) {
        pending = index;
        continue;
      }
      applySlot(draft, index, cleaned);
      continue;
    }
    pending = 0;
    for (const piece of clauses(text)) readPiece(draft, piece);
  }
  if (draft.legality) draft.legality = legalityOf(draft.legality);
  if (!draft.sheetName && draft.name) draft.sheetName = sheetNameFor(draft.name);
  return draft;
}

const ORIGINS = ["貴族", "富人", "貧民", "平民", "香戶", "山民", "軍戶", "菁英", "法戶"] as const;

const ORIGIN_ALIAS: Array<[RegExp, (typeof ORIGINS)[number]]> = [
  [/貴族|皇族|王公|公爵|伯爵|侯爵/, "貴族"],
  [/富人|富裕|富豪|富商|有錢/, "富人"],
  [/貧民|貧窮|貧困|乞丐/, "貧民"],
  [/平民|市民|普通人/, "平民"],
  [/香戶|商戶|商人|商家|商賈/, "香戶"],
  [/山民|山區|大山|山裡|山裏|山村/, "山民"],
  [/軍戶|軍人|軍隊|士兵|軍官|從軍/, "軍戶"],
  [/菁英|精英/, "菁英"],
  [/法戶|律法|法家|法官/, "法戶"],
];

function nearestOrigin(value: string): string {
  const text = plain(value);
  if (!text) return "";
  const hits = ORIGINS.map((name) => ({ name, index: text.indexOf(name) }))
    .filter((item) => item.index >= 0)
    .sort((a, b) => a.index - b.index || b.name.length - a.name.length);
  if (hits[0]) return hits[0].name;
  for (const [pattern, name] of ORIGIN_ALIAS) {
    if (pattern.test(text)) return name;
  }
  return text;
}

function chosen(text: string, pattern: RegExp): string {
  const parts = text.split(/[/／\s]+/).map((part) => part.trim()).filter(Boolean);
  const hits = parts.filter((part) => pattern.test(part));
  return hits.at(-1) ?? "";
}

function fieldBody(index: number, body: string): string {
  let text = plain(body).replace(/^\d+\s*個\s*/, "");
  text = text.replace(/^(?:一個簡單)?\s*/, "");
  text = text.replace(/^(階層|出身|身高|體型|体型|性格|名字|姓名|性別|性别|背景|簡介)\s*[:：.]?\s*/, "");
  text = text.replace(/^介紹自己\s*/, "");
  text = text.replace(/^（[^）]*例如[^）]*）\s*[:：]?\s*/, "");
  text = text.replace(/^\([^)]*例如[^)]*\)\s*[:：]?\s*/, "");
  text = text.replace(/^[:：]\s*/, "").trim();
  if (!text) return "";
  if (index === 5 || index === 6) {
    const pattern = index === 5 ? ALIGNMENT : LEGALITY;
    return chosen(text, pattern) || text;
  }
  return text;
}

function applySlot(draft: CharacterDraft, index: number, value: string) {
  const text = plain(value);
  if (!text || /^(階層|出身|身高|體型|体型|性格|名字|姓名|性別|性别)$/.test(text)) return;
  if (index === 1) draft.origin = nearestOrigin(text);
  else if (index === 2) draft.height = /^\d+(?:\.\d+)?$/.test(text) ? `${text}cm` : text;
  else if (index === 3) draft.physique = toPhysique(text);
  else if (index === 4) draft.traits = listItems(text).slice(0, 4);
  else if (index === 5) draft.alignment = text;
  else if (index === 6) draft.legality = text;
  else if (index === 7) draft.bio = text;
  else if (index === 8) draft.name = text;
  else if (index === 9) draft.gender = text;
}

function readSkillCount(draft: CharacterDraft, text: string): boolean {
  const strong = text.match(/^\d+\s*強\s*(.+)$/);
  if (strong?.[1]) {
    draft.bestSkills = listItems(strong[1]).map(nearestSkill).slice(0, 2);
    return true;
  }
  const weak = text.match(/^\d+\s*弱\s*(.+)$/);
  if (weak?.[1]) {
    const item = listItems(weak[1])[0];
    if (item) draft.worstSkill = nearestSkill(item);
    return true;
  }
  return false;
}

function clauses(text: string): string[] {
  const marks = [...text.matchAll(/最強屬性|第二強屬性|第三強屬性|最高屬性|最強技能|最垃圾技能|最差技能|最弱技能/g)];
  if (marks.length <= 1) return [text];
  return marks
    .map((mark, index) => text.slice(mark.index ?? 0, marks[index + 1]?.index).trim())
    .filter(Boolean);
}

function readAttrs(value: string): string[] {
  const known = attributesIn(value);
  if (known.length) return known.slice(0, 3);
  return listItems(value)
    .map(normalizeAttr)
    .filter((item) => (ATTR_ORDER as readonly string[]).includes(item))
    .slice(0, 3);
}

function rankKey(key: string) {
  return key
    .replace(/第\s*1\s*強/g, "第一")
    .replace(/第\s*2\s*強/g, "第二")
    .replace(/第\s*3\s*強/g, "第三");
}

function skillItems(value: string) {
  const text = plain(value);
  if (/[+＋]/.test(text) || /\d+\s*[.。、．]/.test(text)) {
    return text
      .split(/\s*[+＋]\s*|\d+\s*[.。、．]\s*/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 2);
  }
  return listItems(text).slice(0, 2);
}

function readPiece(draft: CharacterDraft, text: string) {
    const index = Number(text.match(/^(\d+)\s*[.。、．]/)?.[1] ?? 0);
    const { label, value } = splitLabel(text);
    const key = rankKey(label.replace(/（.*?）|\(.*?\)/g, "").replace(/\s+/g, ""));
    if (/階層|出身/.test(key)) draft.origin = nearestOrigin(value) || draft.origin;
    else if (/身高/.test(key)) draft.height = value;
    else if (/體型|体型|體格|體重/.test(key)) draft.physique = toPhysique(value, draft.gender, draft.height);
    else if (/性格/.test(key)) draft.traits = listItems(value).slice(0, 4);
    else if (/名字|姓名/.test(key)) draft.name = value;
    else if (/性別|性别/.test(key)) draft.gender = value;
    else if (/年齡|年龄/.test(key)) draft.age = value;
    else if (/職業|职业/.test(key)) draft.occupation = value;
    else if (/隸屬|隶属|所屬|所属/.test(key)) draft.affiliation = value;
    else if (/資產|资产/.test(key)) draft.wealth = value;
    else if (/背景|簡介|简介/.test(key)) draft.bio = value;
    else if (/第三/.test(key) && !/最強/.test(key)) draft.attributes[2] = normalizeAttr(value);
    else if (/第二/.test(key)) draft.attributes[1] = normalizeAttr(value);
    else if (/最強屬性|最高屬性|^屬性$/.test(key)) {
      const picked = readAttrs(value);
      if (picked.length > 1) draft.attributes = picked;
      else if (picked[0]) draft.attributes[0] = picked[0];
    }
    else if (/最高|第一/.test(key)) draft.attributes[0] = normalizeAttr(value);
    else if (/^屬性/.test(key)) {
      const picked = readAttrs(value);
      if (picked.length) draft.attributes = picked;
    }
    else if (/最強技能|^技能/.test(key) && !/最弱|最垃圾|最差/.test(key)) draft.bestSkills = skillItems(value).map(nearestSkill).slice(0, 2);
    else if (/最垃圾|最差|最弱|弱點/.test(key)) draft.worstSkill = nearestSkill(value);
    else if (/^id$|^編號$/i.test(key)) draft.sheetName = sheetNameFor(value);
    else if (!label && ALIGNMENT.test(value)) draft.alignment = value;
    else if (!label && LEGALITY.test(value)) draft.legality = legalityOf(value);
    else if (!label && GENDER.test(value) && !draft.gender) draft.gender = value;
    else if (!label && index >= 1 && index <= 9) applySlot(draft, index, value);
    else if (!label && index === 8) draft.name = value;
    else if (!label && index === 7) draft.bio = value;
    else if (!label && value) draft.bio = draft.bio ? `${draft.bio} ${value}` : value;
}

const ATTR_ORDER = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;

const ATTR_ALIAS: Record<string, (typeof ATTR_ORDER)[number]> = {
  力量: "體術",
  體能: "體術",
  體力: "體術",
  智力: "知識",
  智能: "知識",
  智慧: "知識",
  敏捷: "靈巧",
  魅力: "社交",
  意志: "精神",
};

function normalizeAttr(value: string) {
  const text = plain(value);
  const known = attributesIn(text);
  if (known[0]) return known[0];
  for (const [alias, name] of Object.entries(ATTR_ALIAS)) {
    if (text.includes(alias)) return name;
  }
  return text;
}

const SKILLS = [
  "近戰格鬥",
  "運動/推拉",
  "擒抱/控制",
  "耐力/承受",
  "閃避/反應",
  "潛行/躲藏",
  "巧手/喬裝",
  "射擊/投擲",
  "搜查/痕跡",
  "觀察/聆聽",
  "閱讀氣氛",
  "危險/預感",
  "取悅/信任",
  "騙術/表演",
  "引導/交涉",
  "打動/領導",
  "分析/道理",
  "法律/科技",
  "勢力/傳聞",
  "神秘/另類",
  "專注/抵抗",
  "殘酷/脅逼",
  "直覺/回憶",
  "安撫/激勵",
] as const;

const SKILL_ALIAS: Record<string, (typeof SKILLS)[number]> = {
  "防禦/承受": "耐力/承受",
  危機感知: "危險/預感",
  危機: "危險/預感",
  格鬥: "近戰格鬥",
  閱讀: "閱讀氣氛",
  氣氛: "閱讀氣氛",
};

function nearestSkill(value: string) {
  const text = plain(value)
    .replace(/閲/g, "閱")
    .replace(/[^\u4e00-\u9fff/]/g, "");
  if (!text) return "";
  if ((SKILLS as readonly string[]).includes(text)) return text;
  if (SKILL_ALIAS[text]) return SKILL_ALIAS[text];
  const sides = text.split("/").filter(Boolean);
  let best = "";
  let score = 0;
  for (const skill of SKILLS) {
    const parts = skill.split("/");
    let next = 0;
    if (sides.length >= 2) {
      sides.forEach((side, index) => {
        parts.forEach((part, partIndex) => {
          if (side === part) next += index === partIndex ? 350 : 120;
          else if (part.includes(side) || side.includes(part)) next += 40;
        });
      });
      if (sides[0] === parts[0]) next += 5;
    } else {
      for (const name of [skill.replace("/", ""), ...parts]) {
        if (text === name) return skill;
        if (text.length >= 2 && name.includes(text)) next = Math.max(next, 200 + text.length * 10);
        else if (name.length >= 2 && text.includes(name)) next = Math.max(next, 180 + name.length * 10);
      }
    }
    if (next > score) {
      score = next;
      best = skill;
    }
  }
  return best || text;
}

function attributesIn(text: string): string[] {
  return ATTR_ORDER
    .map((name) => ({ name, index: text.indexOf(name) }))
    .filter((item) => item.index >= 0)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.name)
    .slice(0, 3);
}

function cell(rowOffset: number, col: number, value: string): SheetUpdate {
  return { find: "角色資料", rowOffset, col, value };
}

export function attributeScore(count: number, index: number): number {
  if (count >= 3) return [5, 4, 3][index] ?? 2;
  if (count === 2) return [4, 3][index] ?? 2;
  return index === 0 ? 4 : 2;
}

export function applyLifeDefaults(draft: CharacterDraft): CharacterDraft {
  const student = /學生/.test(draft.occupation);
  const noble = /貴族/.test(draft.origin);
  const rich = /富人/.test(draft.origin);
  if (!student) return { ...draft, age: "27", wealth: "有點資產" };
  return {
    ...draft,
    age: noble ? "16" : rich ? "18" : "19",
    wealth: rich ? "一般資產" : "大量負債",
  };
}

export function rankedAttributes(attributes: string[]): string[] {
  return attributes.map((item) => item.trim()).filter(Boolean).slice(0, 3);
}

function beside(labels: string[], value: string): SheetUpdate {
  return { findList: labels, colOffset: 2, value };
}

function attributeUpdates(draft: CharacterDraft): SheetUpdate[] {
  const scores = draft.attributeScores;
  const named = scores && ["體術", "靈巧", "感知", "社交", "知識", "精神"].every((name) => Number.isFinite(Number(scores[name as "體術"])));
  const ranked = rankedAttributes(draft.attributes);
  if (!named && ranked.length === 0) return [];
  const updates: SheetUpdate[] = [];
  // Sheet rows are 19, 21, 23, 25, 27, 29. Only column C is the number.
  // Column F is a formula (=C19, =C21, …) and must stay.
  ATTR_ORDER.forEach((name, index) => {
    const score = named
      ? Math.round(Number(scores?.[name]))
      : (() => {
          const place = ranked.findIndex((item) => item.includes(name));
          return place < 0 ? 2 : attributeScore(ranked.length, place);
        })();
    updates.push({
      find: "ATTRIBUTES",
      rowOffset: index * 2 + 1,
      col: 3,
      value: score,
    });
  });
  return updates;
}

export function draftSheetUpdates(draft: CharacterDraft): SheetUpdate[] {
  return [
    ...attributeUpdates(draft),
    ...(draft.bestSkills[0]
      ? [beside(["强項1", "強項1", "專長1"], draft.bestSkills[0])]
      : []),
    ...(draft.bestSkills[1]
      ? [beside(["強項2", "强項2", "專長2"], draft.bestSkills[1])]
      : []),
    ...(draft.worstSkill ? [beside(["弱點1", "弱點"], draft.worstSkill)] : []),
    cell(1, 2, draft.name),
    cell(2, 2, draft.age),
    cell(2, 3, draft.gender),
    cell(2, 5, draft.physique),
    cell(2, 7, draft.height),
    ...(draft.occupation ? [cell(3, 2, draft.occupation)] : []),
    ...draft.traits.slice(0, 2).map((trait, index) => cell(4, index === 0 ? 2 : 3, trait)),
    ...(draft.affiliation ? [cell(5, 2, draft.affiliation)] : []),
    cell(6, 2, draft.origin),
    cell(6, 3, draft.alignment),
    cell(6, 5, draft.legality),
    cell(6, 7, draft.wealth),
    cell(7, 2, draft.bio),
    cell(-1, 2, ""),
    cell(-1, 9, ""),
    cell(-1, 15, ""),
    { cell: "E10", value: "=N40" },
    { cell: "G10", value: "=L40" },
    { findList: ["現在生命"], afterLabel: true, value: "=Q6" },
    { findList: ["現在能量"], afterLabel: true, value: "=Q8" },
  ];
}
