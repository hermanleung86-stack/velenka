import { cashBalance } from "./cash.ts";
import { activeElements, elementSkill, findElement } from "./elements.ts";
import type { Character, Downtime, DowntimeNote, Relationship, Spell } from "./types.ts";

export function isSorcererStudent(character: Character) {
  const text = `${character.occupation} ${character.affiliation} ${character.tags.join(" ")}`;
  return /學生/.test(text) && /術士|學院/.test(text);
}

export function isDetective(character: Character) {
  const text = `${character.occupation} ${character.affiliation} ${character.tags.join(" ")}`;
  return /靈探|偵探/.test(text);
}

function styleSlot(value: unknown) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 9) return -1;
  return n;
}

export function downtimeOf(character: Character): Downtime {
  return {
    intel: character.downtime?.intel ?? [],
    clues: character.downtime?.clues ?? [],
    cash: cashBalance(character),
    cashInitialized: true,
    blackMarketKnown: Boolean(character.downtime?.blackMarketKnown),
    blackMarketAccess: Boolean(character.downtime?.blackMarketAccess),
    secondaryElement: character.downtime?.secondaryElement ?? "",
    wounds: character.downtime?.wounds ?? [],
    crafted: character.downtime?.crafted ?? [],
    stories: character.downtime?.stories ?? [],
    journals: character.downtime?.journals ?? {},
    missionBits: character.downtime?.missionBits ?? {},
    titleUnlocked: character.downtime?.titleUnlocked ?? [],
    titleWorn: (character.downtime?.titleWorn ?? []).slice(0, 3),
    skillBank: character.downtime?.skillBank ?? {},
    attrBank: character.downtime?.attrBank ?? {},
    bondBank: character.downtime?.bondBank ?? {},
    abilityRanks: character.downtime?.abilityRanks ?? {},
    rumor: Math.max(0, Math.round(Number(character.downtime?.rumor) || 0)),
    rumorKnown: Boolean(character.downtime?.rumorKnown),
    storyUnlocked: Boolean(character.downtime?.storyUnlocked),
    growthPoints: Math.max(0, Math.round(Number(character.downtime?.growthPoints) || 0)),
    gachaDraws: Math.max(0, Math.round(Number(character.downtime?.gachaDraws) || 0)),
    choiceTokens: 0,
    couponBalance: Math.max(0, Math.round(Number(character.downtime?.couponBalance) || 0))
      + Math.max(0, Math.round(Number(character.downtime?.choiceTokens) || 0)) * 100,
    look: {
      build: character.downtime?.look?.build === "瘦" || character.downtime?.look?.build === "壯"
        ? character.downtime.look.build
        : "",
      face: character.downtime?.look?.face ?? "",
      expression: character.downtime?.look?.expression ?? "",
      clothes: character.downtime?.look?.clothes ?? "",
      hair: character.downtime?.look?.hair ?? "",
      hat: character.downtime?.look?.hat ?? "",
      pose: character.downtime?.look?.pose ?? "",
      shoes: character.downtime?.look?.shoes ?? "",
      accessory: character.downtime?.look?.accessory ?? "",
      coat: character.downtime?.look?.coat ?? "",
      motion: character.downtime?.look?.motion ?? "",
      scene: character.downtime?.look?.scene ?? "",
      fx: character.downtime?.look?.fx ?? "",
      place: Math.min(100, Math.max(0, Math.round(Number(character.downtime?.look?.place ?? 50) || 50))),
      zoom: Math.min(2.6, Math.max(1, Number(character.downtime?.look?.zoom) || 1.5)),
      zoomX: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(character.downtime?.look?.zoomX)) ? Number(character.downtime?.look?.zoomX) : 50))),
      zoomY: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(character.downtime?.look?.zoomY)) ? Number(character.downtime?.look?.zoomY) : 30))),
      bodyScale: Math.min(2.6, Math.max(1, Number(character.downtime?.look?.bodyScale) || 1.5)),
      bodyY: Math.min(
        100,
        Math.max(0, Math.round(Number.isFinite(Number(character.downtime?.look?.bodyY)) ? Number(character.downtime?.look?.bodyY) : 50)),
      ),
      edge: character.downtime?.look?.edge === "white" ? "white" : Boolean(character.downtime?.look?.edge),
      inkIndex: styleSlot(character.downtime?.look?.inkIndex),
      fontIndex: styleSlot(character.downtime?.look?.fontIndex),
      rev: Math.max(0, Math.round(Number(character.downtime?.look?.rev) || 0)),
      unlocked: character.downtime?.look?.unlocked ?? [],
      blocked: character.downtime?.look?.blocked ?? [],
      clothesUnlocked: character.downtime?.look?.clothesUnlocked ?? [],
      hairUnlocked: character.downtime?.look?.hairUnlocked ?? [],
      facesUnlocked: character.downtime?.look?.facesUnlocked ?? [],
      rendered: character.downtime?.look?.rendered ?? "",
    },
  };
}

function note(title: string, detail: string): DowntimeNote {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim().slice(0, 40),
    detail: detail.trim().slice(0, 240),
    at: Date.now(),
  };
}

function withDowntime(character: Character, downtime: Downtime): Character {
  return { ...character, downtime };
}

export function learnSkill(character: Character, index: number): Character {
  const attributes = character.attributes.map((row, i) =>
    i === index ? { ...row, skillValue: Math.min(8, Math.round(row.skillValue) + 1) } : row,
  );
  return { ...character, attributes };
}

export function rollDie(sides: number) {
  return 1 + Math.floor(Math.random() * sides);
}

/** Accumulated total must be greater than the current number, and at least `minimum`. */
export function progressNeed(current: number, minimum: number) {
  return Math.max(minimum, Math.round(current) + 1);
}

function spendBank(bank: Record<string, number>, key: string, roll: number, need: number) {
  const total = Math.max(0, Math.round(bank[key] || 0)) + roll;
  const next = { ...bank };
  if (total >= need) {
    const left = total - need;
    if (left > 0) next[key] = left;
    else delete next[key];
    return { bank: next, total, gained: true };
  }
  next[key] = total;
  return { bank: next, total, gained: false };
}

export function raiseSkill(character: Character, index: number, roll: number) {
  const row = character.attributes[index];
  if (!row) return { character, message: "沒有這個技能" };
  const key = row.skillName || String(index);
  const need = progressNeed(row.skillValue, 2);
  const downtime = downtimeOf(character);
  const spent = spendBank(downtime.skillBank, key, roll, need);
  let next = withDowntime(character, { ...downtime, skillBank: spent.bank });
  if (spent.gained) next = learnSkill(next, index);
  const message = spent.gained
    ? `${key} 擲出 ${roll}，累積超過 ${need - 1}，技能 +1`
    : `${key} 擲出 ${roll}，累積 ${spent.total}/${need}`;
  return { character: next, message };
}

export function raiseAttribute(character: Character, index: number, roll: number) {
  const row = character.attributes[index];
  if (!row) return { character, message: "沒有這個屬性" };
  const key = row.name || String(index);
  const need = progressNeed(row.value, 1);
  const downtime = downtimeOf(character);
  const spent = spendBank(downtime.attrBank, key, roll, need);
  const attributes = character.attributes.map((attr, i) =>
    i === index && spent.gained ? { ...attr, value: Math.min(12, Math.round(attr.value) + 1) } : attr,
  );
  const next = withDowntime({ ...character, attributes }, { ...downtime, attrBank: spent.bank });
  const message = spent.gained
    ? `${key} 擲出 ${roll}，累積超過 ${need - 1}，屬性 +1`
    : `${key} 擲出 ${roll}，累積 ${spent.total}/${need}`;
  return { character: next, message };
}

export function abilityKey(index: number, name: string) {
  return `${index}:${name}`;
}

export function abilityRank(character: Character, index: number, name: string) {
  return (
    downtimeOf(character).abilityRanks[abilityKey(index, name)] ?? {
      quick: false,
      expert: false,
      value: 0,
    }
  );
}

export function raiseAbility(character: Character, index: number, mode: "fast" | "master") {
  const trait = character.classTraits[index];
  if (!trait?.name) return character;
  const key = abilityKey(index, trait.name);
  const downtime = downtimeOf(character);
  const rank = abilityRank(character, index, trait.name);
  if (mode === "fast" && !rank.quick) {
    return withDowntime(character, {
      ...downtime,
      abilityRanks: {
        ...downtime.abilityRanks,
        [key]: { quick: true, expert: rank.expert, value: rank.value + 1 },
      },
    });
  }
  if (mode === "master" && rank.quick && !rank.expert) {
    return withDowntime(character, {
      ...downtime,
      abilityRanks: {
        ...downtime.abilityRanks,
        [key]: { quick: true, expert: true, value: rank.value + 1 },
      },
    });
  }
  return character;
}

export function trainSpell(character: Character, index: number, mode: "fast" | "master"): Character {
  const spells = character.spells.map((spell, i) => {
    if (i !== index) return spell;
    if (mode === "fast") return { ...spell, quick: true };
    return { ...spell, expert: true };
  });
  return {
    ...character,
    spells,
    elementProficiency: Math.min(20, Math.round(character.elementProficiency) + 1),
  };
}

export function canTrain(spell: Spell, mode: "fast" | "master") {
  if (mode === "fast") return !spell.quick;
  return spell.quick && !spell.expert;
}

export function unlockElement(character: Character, name: string): Character {
  const school = findElement(name);
  if (!school) return character;
  if (school.name === findElement(character.elementName)?.name) return character;
  const downtime = downtimeOf(character);
  return withDowntime(character, { ...downtime, secondaryElement: school.name });
}

export function elementChoices(character: Character) {
  const main = findElement(character.elementName)?.name;
  const sub = downtimeOf(character).secondaryElement;
  return activeElements().filter((row) => row.name !== main && row.name !== sub);
}

export function knowsBlackMarket(character: Character) {
  const downtime = downtimeOf(character);
  const text = `${character.bio} ${character.items.join(" ")} ${character.tags.join(" ")}`;
  const known = downtime.blackMarketKnown || /黑市/.test(text);
  const access = downtime.blackMarketAccess || /黑市許可|黑市牌|可以進入黑市/.test(text);
  return { known, access, open: known && access };
}

export function canCraft(character: Character) {
  const skill = character.attributes.some(
    (row) => /製作|工藝|煉金|修理|機械/.test(`${row.name} ${row.skillName}`) && row.skillValue > 0,
  );
  const trait = character.classTraits.some((row) => /製作|工藝|煉金/.test(`${row.name} ${row.desc}`));
  const kit = character.items.some((item) => /工具|工坊|實驗室|設備|煉金/.test(item));
  return { able: skill || trait, kit, open: (skill || trait) && kit };
}

export function hasSeriousWound(character: Character) {
  if (downtimeOf(character).wounds.length > 0) return true;
  if (character.hp.max <= 0) return false;
  return character.hp.current > 0 && character.hp.current <= Math.floor(character.hp.max * 0.4);
}

export const CORE_ATTRS = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;

export function raiseCore(character: Character, name: string, roll: number) {
  const index = character.attributes.findIndex((row) => row.skillName === name);
  if (index < 0) return { character, message: "沒有這個屬性" };
  const row = character.attributes[index]!;
  const need = progressNeed(row.skillValue, 1);
  const downtime = downtimeOf(character);
  const spent = spendBank(downtime.attrBank, name, roll, need);
  const attributes = character.attributes.map((attr, i) =>
    i === index && spent.gained
      ? { ...attr, skillValue: Math.min(12, Math.round(attr.skillValue) + 1) }
      : attr,
  );
  const next = withDowntime({ ...character, attributes }, { ...downtime, attrBank: spent.bank });
  const message = spent.gained
    ? `${name} 擲出 ${roll}，累積超過 ${need - 1}，屬性 +1`
    : `${name} 擲出 ${roll}，累積 ${spent.total}/${need}`;
  return { character: next, message };
}

export function skillNames(character: Character) {
  const rows: { name: string; value: number; parent: boolean; parentName: string }[] = [];
  const bank = downtimeOf(character).skillBank;
  for (const attr of character.attributes) {
    if (attr.skillName) {
      rows.push({ name: attr.skillName, value: attr.skillValue, parent: true, parentName: attr.skillName });
    }
    for (const name of attr.specialties) {
      if (!name) continue;
      rows.push({
        name,
        value: Math.round(attr.skillValue) + Math.round(bank[name] ?? 0),
        parent: false,
        parentName: attr.skillName,
      });
    }
  }
  return rows;
}

export function raiseNamedSkill(character: Character, name: string): Character {
  const index = character.attributes.findIndex((row) => row.skillName === name);
  if (index >= 0) return learnSkill(character, index);
  const downtime = downtimeOf(character);
  return withDowntime(character, {
    ...downtime,
    skillBank: { ...downtime.skillBank, [name]: (downtime.skillBank[name] ?? 0) + 1 },
  });
}

export function researchSpell(character: Character, name: string): Character {
  if (Math.round(character.elementProficiency) < 20) return character;
  const info = elementSkill(name);
  if (!info || character.spells.some((spell) => spell.name === name)) return character;
  return {
    ...character,
    spells: [
      ...character.spells,
      {
        name: info.name,
        desc: info.desc,
        quick: false,
        quickEffect: info.quick,
        expert: false,
        expertEffect: info.expert,
      },
    ],
  };
}

export function researchChoices(character: Character) {
  const owned = new Set(character.spells.map((spell) => spell.name));
  const schools = [findElement(character.elementName), findElement(downtimeOf(character).secondaryElement)].filter(
    (row): row is NonNullable<typeof row> => Boolean(row),
  );
  return schools.flatMap((school) => school.spells.filter((spell) => !owned.has(spell.name)));
}

export function addIntel(character: Character, title: string, detail: string): Character {
  const downtime = downtimeOf(character);
  return withDowntime(character, {
    ...downtime,
    intel: [note(title, detail), ...downtime.intel].slice(0, 24),
  });
}

export function gatherIntel(character: Character, kind: string, roll: number, knowledge: number) {
  const points = roll + knowledge;
  return {
    character: addIntel(character, kind, `情報點數 ${points}`),
    message: `1d4＝${roll}，知識 ${knowledge}，情報點數 ${points}`,
  };
}

export function buyGoods(character: Character, name: string, price: number) {
  const downtime = downtimeOf(character);
  if (downtime.cash < price) return { character, message: "銀幣不夠" };
  return {
    character: withDowntime(
      { ...character, items: [...character.items, name].slice(0, 40) },
      { ...downtime, cash: downtime.cash - price },
    ),
    message: `買了 ${name}，銀幣 −${price}`,
  };
}

export function wearTitles(character: Character, worn: string[]): Character {
  const downtime = downtimeOf(character);
  const unlocked = new Set(downtime.titleUnlocked);
  const next = worn.filter((name, index) => unlocked.has(name) && worn.indexOf(name) === index).slice(0, 3);
  return withDowntime(character, { ...downtime, titleWorn: next });
}

export function craftListed(
  character: Character,
  name: string,
  category: string,
  need: number,
  price = 0,
  recipe = "",
) {
  const knowledge = attrScore(character, "知識");
  if (category !== "普通物品" && knowledge < need) {
    return { character, message: `知識 ${knowledge}，需要 ${need}` };
  }
  const downtime = downtimeOf(character);
  const blueprint = recipe.trim();
  if (blueprint) {
    const owned = [...character.items, ...downtime.crafted].some((row) => row.includes(blueprint));
    if (!owned) return { character, message: `需要配方：${blueprint}` };
  }
  const cost = Math.max(0, Math.round(price));
  if (downtime.cash < cost) return { character, message: "銀幣不夠材料費" };
  return {
    character: withDowntime(
      { ...character, items: [...character.items, name].slice(0, 40) },
      {
        ...downtime,
        cash: downtime.cash - cost,
        crafted: [name, ...downtime.crafted].slice(0, 12),
      },
    ),
    message: cost ? `做成 ${name}，材料 −${cost} 銀幣` : `做成 ${name}`,
  };
}

export function payFace(character: Character, face: string, price: number) {
  const downtime = downtimeOf(character);
  if (downtime.cash < price) return { character, message: "銀幣不夠" };
  const next = unlockFace(character, face);
  return {
    character: withDowntime(next, { ...downtimeOf(next), cash: Math.max(0, downtime.cash - price) }),
    message: `整容 ${face}，銀幣 −${price}`,
  };
}

export function addClue(character: Character, title: string, detail: string, intelTitle: string): Character {
  const downtime = downtimeOf(character);
  return withDowntime(character, {
    ...downtime,
    clues: [note(title, `來自情報：${intelTitle}。${detail}`), ...downtime.clues].slice(0, 24),
  });
}

export const DEFAULT_CLOTHES = ["便服", "制服", "外套"];
export const DEFAULT_HAIR = ["原髮", "束髮", "短髮"];
export const EXTRA_CLOTHES = ["禮服", "夜行衣", "戰鬥裝"];
export const EXTRA_HAIR = ["染髮", "編髮", "兜帽"];
export const EXTRA_FACES = ["清秀", "銳利", "面罩"];

export function attrScore(character: Character, name: string) {
  const row = character.attributes.find(
    (attr) => attr.skillName === name || attr.name === name || attr.name.includes(name),
  );
  return Math.max(0, Math.round(row?.skillValue || row?.value || 0));
}

export function rollAttrDie(character: Character, name: string) {
  const score = attrScore(character, name);
  const sides = Math.max(2, score || 2);
  return { score, sides, roll: rollDie(sides) };
}

export function knowsRumor(character: Character) {
  if (downtimeOf(character).rumorKnown) return true;
  const skills = character.attributes.flatMap((row) => [row.skillName, row.name, ...row.specialties]);
  const blob = [
    ...skills,
    ...character.classTraits.flatMap((row) => [row.name, row.desc]),
    ...character.spells.flatMap((row) => [row.name, row.desc]),
    ...character.items,
    ...character.traits,
  ].join(" ");
  return /謠言/.test(blob);
}

export function spreadRumor(character: Character, title: string, roll: number) {
  const downtime = downtimeOf(character);
  const gain = Math.max(1, roll);
  return {
    character: withDowntime(character, {
      ...downtime,
      rumor: downtime.rumor + gain,
      stories: [note("謠言", title), ...downtime.stories].slice(0, 24),
    }),
    message: `知識骰 ${gain}，謠言強度 ${downtime.rumor + gain}`,
  };
}

export function craftItem(character: Character, name: string, roll: number, agile: number): Character {
  const downtime = downtimeOf(character);
  const item = `${name.trim().slice(0, 28)}（${roll}+${agile}）`.slice(0, 40);
  return withDowntime(
    { ...character, items: [...character.items, item].slice(0, 40) },
    { ...downtime, crafted: [item, ...downtime.crafted].slice(0, 12) },
  );
}

export function restCharacter(character: Character, roll: number) {
  const spent = Math.min(character.stress.current, Math.max(1, roll));
  return {
    character: {
      ...character,
      stress: { ...character.stress, current: Math.max(0, character.stress.current - spent) },
    },
    message: `精神骰 ${roll}，壓力 −${spent}`,
  };
}

export function healCharacter(character: Character, roll: number) {
  const gain = Math.max(1, roll);
  const downtime = downtimeOf(character);
  const current = Math.min(character.hp.max, character.hp.current + gain);
  return {
    character: withDowntime(
      { ...character, hp: { ...character.hp, current } },
      { ...downtime, wounds: downtime.wounds.slice(1) },
    ),
    message: `體術骰 ${gain}，生命到 ${current}`,
  };
}

export function tryRelation(character: Character, index: number, roll: number, social: number) {
  const row = character.relationships[index];
  const raw = String(row?.level ?? "").trim();
  const level = raw !== "" && Number.isFinite(Number(raw)) ? Number(raw) : 0;
  const key = row?.name || String(index);
  const downtime = downtimeOf(character);
  const gain = roll + Math.max(0, social);
  const bank = (downtime.bondBank[key] ?? 0) + gain;
  const need = Math.max(2, level * 2);
  if (bank >= need) {
    const bumped = bumpRelation(character, index);
    return {
      character: withDowntime(bumped, {
        ...downtimeOf(bumped),
        bondBank: { ...downtime.bondBank, [key]: bank - need },
      }),
      message: `1d4＝${roll}，社交 ${social}，累積到 ${need}，關係升一級`,
    };
  }
  return {
    character: withDowntime(character, {
      ...downtime,
      bondBank: { ...downtime.bondBank, [key]: bank },
    }),
    message: `1d4＝${roll}，社交 ${social}，累積 ${bank}/${need}`,
  };
}

function withLook(character: Character, patch: Partial<Downtime["look"]>): Character {
  const downtime = downtimeOf(character);
  return withDowntime(character, { ...downtime, look: { ...downtime.look, ...patch } });
}

export function setBuild(character: Character, build: "瘦" | "壯") {
  return withLook(character, { build });
}

export function unlockFace(character: Character, face: string) {
  const look = downtimeOf(character).look;
  const facesUnlocked = look.facesUnlocked.includes(face)
    ? look.facesUnlocked
    : [...look.facesUnlocked, face];
  return withLook(character, { face, facesUnlocked });
}

export function unlockClothes(character: Character, clothes: string) {
  const look = downtimeOf(character).look;
  const clothesUnlocked = look.clothesUnlocked.includes(clothes)
    ? look.clothesUnlocked
    : [...look.clothesUnlocked, clothes];
  return withLook(character, { clothes, clothesUnlocked });
}

export function unlockHair(character: Character, hair: string) {
  const look = downtimeOf(character).look;
  const hairUnlocked = look.hairUnlocked.includes(hair)
    ? look.hairUnlocked
    : [...look.hairUnlocked, hair];
  return withLook(character, { hair, hairUnlocked });
}

export function wearLook(character: Character, patch: Partial<Downtime["look"]>) {
  const prev = downtimeOf(character).look.rev || 0;
  return withLook(character, { ...patch, rev: Math.max(prev + 1, Date.now()) });
}

export function intelPoints(character: Character) {
  return downtimeOf(character).intel.reduce((sum, note) => {
    if (!String(note.detail).includes("情報") && !String(note.title).includes("情報")) return sum;
    const matched = /(\d+)/.exec(note.detail) ?? /(\d+)/.exec(note.title);
    return sum + (matched ? Number(matched[1]) : 0);
  }, 0);
}

export function takeJob(character: Character, name: string, pay: number): Character {
  const downtime = downtimeOf(character);
  return withDowntime(character, {
    ...downtime,
    cash: downtime.cash + Math.max(0, Math.round(pay)),
    stories: [note("打工", `${name}，兩星期，銀幣 +${pay}`), ...downtime.stories].slice(0, 24),
  });
}

export function marketDeal(character: Character, detail: string): Character {
  const downtime = downtimeOf(character);
  return withDowntime(character, {
    ...downtime,
    cash: Math.max(0, downtime.cash - 1),
    stories: [note("黑市", detail), ...downtime.stories].slice(0, 24),
  });
}

export function bumpRelation(character: Character, index: number): Character {
  const relationships = character.relationships.map((row, i) => {
    if (i !== index) return row;
    const level = String(row.level || "").trim();
    const numeric = Number(level);
    return {
      ...row,
      level: Number.isFinite(numeric) && level !== "" ? String(numeric + 1) : level || "1",
    };
  });
  return { ...character, relationships };
}

export function noteRelation(
  character: Character,
  name: string,
  relation: string,
  detail: string,
): Character {
  const clean = name.trim().slice(0, 40);
  if (!clean) return character;
  const relationships = character.relationships.map((row) => ({ ...row }));
  const index = relationships.findIndex((row) => row.name.trim() === clean);
  const change = detail.trim().slice(0, 160);
  const rel = relation.trim().slice(0, 24);
  if (index >= 0) {
    const row = relationships[index]!;
    relationships[index] = {
      ...row,
      relation: rel || row.relation,
      desc: [row.desc.trim(), change].filter(Boolean).join("\n").slice(0, 240),
    };
    return { ...character, relationships };
  }
  relationships.push({
    name: clean,
    relation: rel || "角色",
    level: "1",
    desc: change,
    effect: "",
  });
  return { ...character, relationships: relationships.slice(0, 24) };
}

export function giveItem(character: Character, name: string): Character {
  const item = name.trim().slice(0, 40);
  if (!item) return character;
  return { ...character, items: [...character.items, item].slice(0, 40) };
}

export function dropNamedItem(character: Character, index: number): Character {
  return { ...character, items: character.items.filter((_, i) => i !== index) };
}

export function silverText(amount: number) {
  const silver = Math.max(0, Math.round(Number(amount) || 0));
  const gold = Math.floor(silver / 100);
  const rest = silver % 100;
  if (gold <= 0) return `${silver} 銀幣`;
  if (rest === 0) return `${silver} 銀幣 · ${gold} 金幣`;
  return `${silver} 銀幣 · ${gold} 金幣 ${rest} 銀`;
}

export function addRelation(
  character: Character,
  input: { name: string; kind: "角色" | "勢力"; detail: string },
): Character {
  const row: Relationship = {
    name: input.name.trim().slice(0, 40),
    relation: input.kind,
    level: String(1 + hiddenRelationShift(character, input.name)),
    desc: input.detail.trim().slice(0, 120),
    effect: "",
  };
  return { ...character, relationships: [...character.relationships, row].slice(0, 24) };
}

function hiddenRelationShift(character: Character, name: string) {
  const salt = `${character.tabId}:${name.trim()}`;
  let shift = 0;
  if (character.alignment === "善良" && stableBit(salt, "good")) shift += 1;
  if (character.legality === "守法" && stableBit(salt, "law")) shift += 1;
  return shift;
}

function stableBit(salt: string, tag: string) {
  let n = 0;
  const text = `${salt}:${tag}`;
  for (let i = 0; i < text.length; i += 1) n = (n * 33 + text.charCodeAt(i)) >>> 0;
  return n % 2 === 1;
}

export function addStory(
  character: Character,
  detail: string,
  flags: { known?: boolean; access?: boolean; wound?: string; rumor?: boolean },
): Character {
  const downtime = downtimeOf(character);
  const wounds = flags.wound?.trim()
    ? [...downtime.wounds, flags.wound.trim().slice(0, 40)].slice(0, 8)
    : downtime.wounds;
  return withDowntime(character, {
    ...downtime,
    blackMarketKnown: downtime.blackMarketKnown || Boolean(flags.known),
    blackMarketAccess: downtime.blackMarketAccess || Boolean(flags.access),
    rumorKnown: downtime.rumorKnown || Boolean(flags.rumor),
    wounds,
    stories: [note("故事", detail), ...downtime.stories].slice(0, 24),
  });
}
