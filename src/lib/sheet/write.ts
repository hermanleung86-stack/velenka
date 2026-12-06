import type { Character, StatField } from "./types.ts";
import { sheetOwnsElementSkills, sheetOwnsElementTraits } from "./elements.ts";

export type SheetUpdate = {
  cell?: string;
  find?: string;
  findList?: string[];
  rowOffset?: number;
  col?: number;
  colOffset?: number;
  afterLabel?: boolean;
  value: string | number;
};

function isPortraitValue(value: string | number) {
  const text = String(value);
  return /https?:\/\/.*(googleusercontent|sheets-images|lh[0-9-]+\.google)/i.test(
    text,
  );
}

export function isPortraitUpdate(update: SheetUpdate): boolean {
  const label = `${update.find ?? ""} ${(update.findList ?? []).join(" ")}`;
  if (/圖片|肖像|portrait|image/i.test(label)) return true;
  return isPortraitValue(update.value);
}

function changed(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

function identity(
  rowOffset: number,
  col: number,
  value: string | number,
): SheetUpdate {
  return { find: "角色資料", rowOffset, col, value };
}

const RESOURCE_LABELS: Record<
  StatField,
  { current: string[]; max: string[] }
> = {
  hp: { current: ["現在生命"], max: ["最大生命"] },
  energy: { current: ["現在能量"], max: ["最大能量"] },
  stress: {
    current: ["現在壓力", "現在意志"],
    max: ["最大壓力", "最大意志"],
  },
  leadership: { current: ["現在領導"], max: ["最大領導"] },
  knowledge: {
    current: ["現在知識點", "知識點"],
    max: ["知識點最大", "最大知識點"],
  },
};

export function resourceUpdate(
  field: StatField,
  part: "current" | "max",
  value: string | number,
): SheetUpdate {
  return {
    findList: RESOURCE_LABELS[field][part],
    afterLabel: true,
    value,
  };
}

export function diffUpdates(prev: Character, next: Character): SheetUpdate[] {
  const out: SheetUpdate[] = [];
  const add = (u: SheetUpdate, oldVal: unknown, newVal: unknown) => {
    if (changed(oldVal, newVal)) out.push(u);
  };

  add(identity(1, 2, next.name), prev.name, next.name);
  add(identity(-1, 2, next.tags[0] ?? ""), prev.tags[0] ?? "", next.tags[0] ?? "");
  add(identity(-1, 9, next.tags[1] ?? ""), prev.tags[1] ?? "", next.tags[1] ?? "");
  add(identity(-1, 15, next.tags[2] ?? ""), prev.tags[2] ?? "", next.tags[2] ?? "");
  add(identity(2, 2, next.age), prev.age, next.age);
  add(identity(2, 3, next.gender), prev.gender, next.gender);
  add(identity(2, 5, next.physique), prev.physique, next.physique);
  add(identity(2, 7, next.height), prev.height, next.height);
  add(identity(3, 2, next.occupation), prev.occupation, next.occupation);
  for (const [i, col] of [2, 3, 5, 7].entries()) {
    if (i >= 2 && sheetOwnsElementTraits(next)) continue;
    add(identity(4, col, next.traits[i] ?? ""), prev.traits[i] ?? "", next.traits[i] ?? "");
  }
  add(identity(5, 2, next.affiliation), prev.affiliation, next.affiliation);
  add(identity(6, 2, next.origin), prev.origin, next.origin);
  add(identity(6, 3, next.alignment), prev.alignment, next.alignment);
  add(identity(6, 5, next.legality), prev.legality, next.legality);
  add(identity(6, 7, next.wealth), prev.wealth, next.wealth);
  add(identity(7, 2, next.bio), prev.bio, next.bio);

  add(resourceUpdate("hp", "max", next.hp.max), prev.hp.max, next.hp.max);
  add(resourceUpdate("hp", "current", next.hp.current), prev.hp.current, next.hp.current);
  add(resourceUpdate("energy", "max", next.energy.max), prev.energy.max, next.energy.max);
  add(
    resourceUpdate("energy", "current", next.energy.current),
    prev.energy.current,
    next.energy.current,
  );
  add(resourceUpdate("stress", "max", next.stress.max), prev.stress.max, next.stress.max);
  add(
    resourceUpdate("stress", "current", next.stress.current),
    prev.stress.current,
    next.stress.current,
  );
  add(
    { findList: ["總護甲"], afterLabel: true, value: next.armor },
    prev.armor,
    next.armor,
  );
  add(
    { findList: ["跳躍力"], afterLabel: true, value: next.jump },
    prev.jump,
    next.jump,
  );
  add(
    resourceUpdate("leadership", "max", next.leadership.max),
    prev.leadership.max,
    next.leadership.max,
  );
  add(
    resourceUpdate("leadership", "current", next.leadership.current),
    prev.leadership.current,
    next.leadership.current,
  );
  add(
    resourceUpdate("knowledge", "max", next.knowledge.max),
    prev.knowledge?.max,
    next.knowledge.max,
  );
  add(
    resourceUpdate("knowledge", "current", next.knowledge.current),
    prev.knowledge?.current,
    next.knowledge.current,
  );
  add(
    { findList: ["先攻值", "先攻"], afterLabel: true, value: next.initiative },
    prev.initiative,
    next.initiative,
  );

  if (changed(prev.followers, next.followers)) {
    out.push({
      findList: ["手下：", "手下:"],
      value: next.followers ? `手下： ${next.followers}` : "",
    });
  }

  for (let i = 0; i < 3; i += 1) {
    const oldV = prev.specialties[i]?.value ?? "";
    const newV = next.specialties[i]?.value ?? "";
    const n = i + 1;
    add(
      {
        findList: [`專長${n}`, `強項${n}`, `强項${n}`],
        afterLabel: true,
        value: newV || "沒有",
      },
      oldV,
      newV,
    );
  }

  add(
    {
      findList: ["弱點1", "弱點"],
      afterLabel: true,
      value: next.weakness?.name ?? "",
    },
    prev.weakness?.name ?? "",
    next.weakness?.name ?? "",
  );

  const attrFind = "ATTRIBUTES";
  const attrCount = Math.max(prev.attributes.length, next.attributes.length);
  for (let i = 0; i < attrCount; i += 1) {
    const p = prev.attributes[i];
    const n = next.attributes[i];
    if (!n) continue;
    const row = i + 1;
    add({ find: attrFind, rowOffset: row, col: 2, value: n.name }, p?.name, n.name);
    add({ find: attrFind, rowOffset: row, col: 3, value: n.value }, p?.value, n.value);
    add(
      { find: attrFind, rowOffset: row, col: 5, value: n.skillName },
      p?.skillName,
      n.skillName,
    );
    add(
      { find: attrFind, rowOffset: row, col: 6, value: n.skillValue },
      p?.skillValue,
      n.skillValue,
    );
    for (const [si, col] of [8, 12, 15, 19].entries()) {
      add(
        { find: attrFind, rowOffset: row, col, value: n.specialties[si] ?? "" },
        p?.specialties[si] ?? "",
        n.specialties[si] ?? "",
      );
    }
  }

  const wFind = "WEAPONS";
  const wCount = Math.max(prev.weapons.length, next.weapons.length, 4);
  for (let i = 0; i < wCount; i += 1) {
    const p = prev.weapons[i];
    const n = next.weapons[i];
    const row = i + 2;
    const name = n?.name ?? "";
    add({ find: wFind, rowOffset: row, col: 2, value: name || "無" }, p?.name ?? "", name);
    if (!n) continue;
    add({ find: wFind, rowOffset: row, col: 4, value: n.range }, p?.range, n.range);
    add({ find: wFind, rowOffset: row, col: 6, value: n.damage }, p?.damage, n.damage);
    add(
      { find: wFind, rowOffset: row, col: 8, value: n.maxDamage },
      p?.maxDamage,
      n.maxDamage,
    );
    add({ find: wFind, rowOffset: row, col: 10, value: n.req }, p?.req, n.req);
    add({ find: wFind, rowOffset: row, col: 12, value: n.law }, p?.law, n.law);
  }

  const aCount = Math.max(prev.armors.length, next.armors.length, 2);
  for (let i = 0; i < aCount; i += 1) {
    const p = prev.armors[i];
    const n = next.armors[i];
    const row = i + 2;
    const name = n?.name ?? "";
    add({ find: wFind, rowOffset: row, col: 14, value: name || "無" }, p?.name ?? "", name);
    if (!n) continue;
    add({ find: wFind, rowOffset: row, col: 17, value: n.armor }, p?.armor, n.armor);
    add({ find: wFind, rowOffset: row, col: 19, value: n.req }, p?.req, n.req);
    add({ find: wFind, rowOffset: row, col: 21, value: n.law }, p?.law, n.law);
  }

  const sFind = "SPELLS";
  add(
    { find: sFind, rowOffset: 1, col: 4, value: next.elementProficiency },
    prev.elementProficiency,
    next.elementProficiency,
  );
  add(
    { find: sFind, rowOffset: 1, col: 6, value: next.elementName },
    prev.elementName,
    next.elementName,
  );

  // 0級 / 1級術式 are FILTER formulas keyed off the element name.
  if (!sheetOwnsElementSkills(next)) {
    const cCount = Math.max(prev.cantrips.length, next.cantrips.length, 2);
    for (let i = 0; i < cCount; i += 1) {
      const p = prev.cantrips[i];
      const n = next.cantrips[i];
      const row = i + 3;
      add({ find: sFind, rowOffset: row, col: 2, value: n?.name ?? "" }, p?.name, n?.name ?? "");
      add({ find: sFind, rowOffset: row, col: 3, value: n?.desc ?? "" }, p?.desc, n?.desc ?? "");
    }

    const spCount = Math.max(prev.spells.length, next.spells.length);
    for (let i = 0; i < spCount; i += 1) {
      const p = prev.spells[i];
      const n = next.spells[i];
      const row = i + 6;
      add({ find: sFind, rowOffset: row, col: 2, value: n?.name ?? "" }, p?.name, n?.name ?? "");
      add({ find: sFind, rowOffset: row, col: 3, value: n?.desc ?? "" }, p?.desc, n?.desc ?? "");
      if (!n) continue;
      add(
        { find: sFind, rowOffset: row, col: 12, value: n.quickEffect },
        p?.quickEffect,
        n.quickEffect,
      );
      add(
        { find: sFind, rowOffset: row, col: 14, value: n.expertEffect },
        p?.expertEffect,
        n.expertEffect,
      );
    }
  }

  const itemSlots: Array<[number, number]> = [
    [1, 17],
    [1, 20],
    [2, 17],
    [2, 20],
    [3, 17],
  ];
  for (let i = 0; i < itemSlots.length; i += 1) {
    const [row, col] = itemSlots[i];
    add(
      { find: sFind, rowOffset: row, col, value: next.items[i] ?? "" },
      prev.items[i] ?? "",
      next.items[i] ?? "",
    );
  }

  const tFind = "CLASS TRAITS";
  const prevTraits = prev.classTraits ?? [];
  const nextTraits = next.classTraits ?? [];
  const tCount = Math.max(prevTraits.length, nextTraits.length);
  for (let i = 0; i < tCount; i += 1) {
    const p = prevTraits[i];
    const n = nextTraits[i];
    const row = i + 1;
    add({ find: tFind, rowOffset: row, col: 2, value: n?.name ?? "" }, p?.name ?? "", n?.name ?? "");
    add({ find: tFind, rowOffset: row, col: 3, value: n?.desc ?? "" }, p?.desc ?? "", n?.desc ?? "");
    add({ find: tFind, rowOffset: row, col: 15, value: n?.tone ?? "" }, p?.tone ?? "", n?.tone ?? "");
  }

  const subFind = "SUBORDINATES";
  const prevSubs = prev.subordinates ?? [];
  const nextSubs = next.subordinates ?? [];
  const subCount = Math.max(prevSubs.length, nextSubs.length);
  for (let i = 0; i < subCount; i += 1) {
    const p = prevSubs[i];
    const n = nextSubs[i];
    const row = i + 1;
    add({ find: subFind, rowOffset: row, col: 2, value: n?.name ?? "" }, p?.name ?? "", n?.name ?? "");
    add({ find: subFind, rowOffset: row, col: 3, value: n?.desc ?? "" }, p?.desc ?? "", n?.desc ?? "");
  }

  const rFind = "RELATIONSHIPS";
  const prevRels = prev.relationships ?? [];
  const nextRels = next.relationships ?? [];
  const rCount = Math.max(prevRels.length, nextRels.length);
  for (let i = 0; i < rCount; i += 1) {
    const p = prevRels[i];
    const n = nextRels[i];
    const row = i + 2;
    add({ find: rFind, rowOffset: row, col: 2, value: n?.name ?? "" }, p?.name ?? "", n?.name ?? "");
    add(
      { find: rFind, rowOffset: row, col: 4, value: n?.relation ?? "" },
      p?.relation ?? "",
      n?.relation ?? "",
    );
    add({ find: rFind, rowOffset: row, col: 6, value: n?.level ?? "" }, p?.level ?? "", n?.level ?? "");
    add({ find: rFind, rowOffset: row, col: 8, value: n?.desc ?? "" }, p?.desc ?? "", n?.desc ?? "");
    add(
      { find: rFind, rowOffset: row, col: 17, value: n?.effect ?? "" },
      p?.effect ?? "",
      n?.effect ?? "",
    );
  }

  return out.filter((row) => !isPortraitUpdate(row));
}

export function livePlayUpdates(character: Character): SheetUpdate[] {
  const next = character;
  const out: SheetUpdate[] = [
    resourceUpdate("hp", "max", next.hp.max),
    resourceUpdate("hp", "current", next.hp.current),
    resourceUpdate("energy", "max", next.energy.max),
    resourceUpdate("energy", "current", next.energy.current),
    resourceUpdate("stress", "max", next.stress.max),
    resourceUpdate("stress", "current", next.stress.current),
    { findList: ["總護甲"], afterLabel: true, value: next.armor },
    { findList: ["跳躍力"], afterLabel: true, value: next.jump },
    resourceUpdate("leadership", "max", next.leadership.max),
    resourceUpdate("leadership", "current", next.leadership.current),
    resourceUpdate("knowledge", "max", next.knowledge.max),
    resourceUpdate("knowledge", "current", next.knowledge.current),
    { findList: ["先攻值", "先攻"], afterLabel: true, value: next.initiative },
  ];
  const wFind = "WEAPONS";
  const wCount = Math.max(next.weapons.length, 4);
  for (let i = 0; i < wCount; i += 1) {
    const n = next.weapons[i];
    const row = i + 2;
    out.push({ find: wFind, rowOffset: row, col: 2, value: n?.name || "無" });
    if (!n) continue;
    out.push({ find: wFind, rowOffset: row, col: 4, value: n.range });
    out.push({ find: wFind, rowOffset: row, col: 6, value: n.damage });
    out.push({ find: wFind, rowOffset: row, col: 8, value: n.maxDamage });
    out.push({ find: wFind, rowOffset: row, col: 10, value: n.req });
    out.push({ find: wFind, rowOffset: row, col: 12, value: n.law });
  }
  const aCount = Math.max(next.armors.length, 2);
  for (let i = 0; i < aCount; i += 1) {
    const n = next.armors[i];
    const row = i + 2;
    out.push({ find: wFind, rowOffset: row, col: 14, value: n?.name || "無" });
    if (!n) continue;
    out.push({ find: wFind, rowOffset: row, col: 17, value: n.armor });
    out.push({ find: wFind, rowOffset: row, col: 19, value: n.req });
    out.push({ find: wFind, rowOffset: row, col: 21, value: n.law });
  }
  const sFind = "SPELLS";
  const itemSlots: Array<[number, number]> = [
    [1, 17],
    [1, 20],
    [2, 17],
    [2, 20],
    [3, 17],
  ];
  for (let i = 0; i < itemSlots.length; i += 1) {
    const [row, col] = itemSlots[i];
    out.push({ find: sFind, rowOffset: row, col, value: next.items[i] ?? "" });
  }
  return out;
}

export function mergeUpdates(...lists: SheetUpdate[][]): SheetUpdate[] {
  const seen = new Set<string>();
  const out: SheetUpdate[] = [];
  for (const list of lists) {
    for (const update of list) {
      const key = JSON.stringify(update);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(update);
    }
  }
  return out;
}
