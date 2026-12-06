import type { Character, Enemy, EnemyAbility, EnemyFact, Resource } from "./types.ts";
import { parseCharacter, stripMarks, type Grid } from "./parse.ts";

function at(grid: Grid, r: number, c: number): string {
  return (grid[r]?.[c] ?? "").replace(/\s+/g, " ").trim();
}

function num(value: string): number {
  const n = Number.parseFloat(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function nonempty(value: string): boolean {
  const v = stripMarks(value);
  return v.length > 0 && v !== "無" && v !== "没有" && v !== "沒有";
}

function hasText(value: string): boolean {
  return stripMarks(value).length > 0;
}

export function slugId(value: string): string {
  return stripMarks(value)
    .toLowerCase()
    .replace(/[\/／]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^\w\u4e00-\u9fff-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

const IMAGE_URL =
  /https?:\/\/[^\s"'<>]+(?:\.(?:png|jpe?g|webp|gif)(?:\?[^\s"'<>]*)?|lh[0-9]\.googleusercontent\.com\/[^\s"'<>]+|googleusercontent\.com\/[^\s"'<>]+|docs\.google\.com\/sheets-images-rt\/[^\s"'<>]+)/i;

const DRIVE_FILE = /drive\.google\.com\/(?:file\/d\/|open\?id=)([a-zA-Z0-9_-]+)/;

export function normalizeImageUrl(raw: string): string | null {
  const text = raw.trim().replace(/^=IMAGE\((?:"|')/i, "").replace(/(?:"|')\)$/, "");
  const drive = text.match(DRIVE_FILE);
  if (drive) return `https://drive.google.com/uc?export=view&id=${drive[1]}`;
  const hit = text.match(IMAGE_URL);
  return hit ? hit[0] : null;
}

export function firstImageUrl(grid: Grid): string | null {
  for (const row of grid) {
    for (const cell of row) {
      const url = normalizeImageUrl(String(cell ?? ""));
      if (url) return url;
    }
  }
  return null;
}

function looksLikeCharacter(grid: Grid): boolean {
  return grid.some((row) =>
    (row ?? []).some((c) => /角色資料|ATTRIBUTES|WEAPONS/.test(String(c ?? ""))),
  );
}

function looksLikeCatalog(grid: Grid): boolean {
  const header = (grid[0] ?? []).map((c) => stripMarks(c));
  if (header.length < 2) return false;
  const joined = header.join(" ");
  return /名稱|名字|name/i.test(joined) && /生命|HP|護甲|傷害|描述|近戰|遠程/i.test(joined);
}

function headerIndex(header: string[], re: RegExp): number {
  return header.findIndex((h) => re.test(h));
}

function resource(label: string, current: number, max = current): Resource {
  const cap = Math.max(0, max);
  return { label, current: Math.max(0, current), max: cap || current };
}

const SKIP_LABEL = /^(圖片|肖像|image|portrait)$/i;

const FIELD_KEY: Array<[RegExp, string]> = [
  [/^名字$|^名稱$|^name$/i, "name"],
  [/^陣營$|^所屬$/, "affiliation"],
  [/^近戰$/, "melee"],
  [/^遠程$|^遠距$/, "ranged"],
  [/^回避$|^迴避$/, "dodge"],
  [/^弱點$/, "weakness"],
  [/^生命力$|^生命$|^HP$|^hp$/i, "hp"],
  [/^特殊$/, "special"],
  [/^簡介$|^描述$|^背景$/, "bio"],
  [/^職業$|^類型$/, "occupation"],
  [/^護甲$|^防禦$/, "armor"],
  [/^能量$/, "energy"],
];

function keyForLabel(label: string): string | null {
  const hit = FIELD_KEY.find(([re]) => re.test(label));
  return hit ? hit[1] : null;
}

function isFieldLabel(raw: string): boolean {
  const label = stripMarks(raw).replace(/[:：]\s*$/, "");
  if (!label || SKIP_LABEL.test(label)) return false;
  if (keyForLabel(label)) return true;
  if (label.length > 8) return false;
  if (/\d|[\/／]/.test(label)) return false;
  return /^[\u4e00-\u9fff]{1,8}$/.test(label);
}

function collectPairs(grid: Grid): EnemyFact[] {
  const pairs: EnemyFact[] = [];
  const seen = new Set<string>();
  for (let r = 0; r < grid.length; r += 1) {
    const row = grid[r] ?? [];
    for (let c = 0; c < row.length; c += 1) {
      const raw = at(grid, r, c);
      const label = stripMarks(raw).replace(/[:：]\s*$/, "");
      if (!label || SKIP_LABEL.test(label)) continue;
      if (!isFieldLabel(label)) continue;
      if (seen.has(label)) continue;
      let value = "";
      if (/[:：]/.test(raw)) value = raw.split(/[:：]/).slice(1).join(":").trim();
      if (!value) {
        for (let d = 1; d <= 3; d += 1) {
          const next = at(grid, r, c + d);
          if (hasText(next)) {
            value = next;
            break;
          }
        }
      }
      if (!hasText(value)) continue;
      const valueLabel = stripMarks(value).replace(/[:：]\s*$/, "");
      if (isFieldLabel(valueLabel) && keyForLabel(valueLabel)) continue;
      seen.add(label);
      pairs.push({ label, value: stripMarks(value) });
    }
  }
  return pairs;
}

function emptyEnemy(id: string, name: string): Enemy {
  return {
    id,
    name,
    tags: [],
    portrait: null,
    hp: resource("生命力", 0, 0),
    energy: null,
    armor: 0,
    occupation: "",
    affiliation: "",
    bio: "",
    traits: [],
    skills: [],
    weapons: [],
    abilities: [],
    facts: [],
    melee: "",
    ranged: "",
    dodge: "",
    weakness: "",
    special: "",
    fields: [],
  };
}

function applyPairs(enemy: Enemy, pairs: EnemyFact[]): Enemy {
  const picked: Record<string, string> = {};
  const extras: EnemyFact[] = [];
  for (const pair of pairs) {
    const key = keyForLabel(pair.label);
    if (key && picked[key] === undefined) picked[key] = pair.value;
    else extras.push(pair);
  }
  const hpValue = picked.hp ?? "";
  const hpNum = num(hpValue);
  const skills: Enemy["skills"] = [];
  if (hasText(picked.melee ?? "")) skills.push({ name: "近戰", value: num(picked.melee) });
  if (hasText(picked.ranged ?? "")) skills.push({ name: "遠程", value: num(picked.ranged) });
  if (hasText(picked.dodge ?? "")) skills.push({ name: "回避", value: num(picked.dodge) });

  const abilities: EnemyAbility[] = [];
  if (hasText(picked.special ?? "")) {
    abilities.push({ name: "特殊", desc: picked.special });
  }

  const name = stripMarks(picked.name || enemy.name);
  return {
    ...enemy,
    name: name || enemy.name,
    id: enemy.id,
    affiliation: stripMarks(picked.affiliation ?? enemy.affiliation),
    occupation: stripMarks(picked.occupation ?? enemy.occupation),
    melee: picked.melee ?? "",
    ranged: picked.ranged ?? "",
    dodge: picked.dodge ?? "",
    weakness: picked.weakness ?? "",
    special: picked.special ?? "",
    bio: picked.bio ?? enemy.bio,
    hp: resource("生命力", hpNum, hpNum),
    energy: picked.energy ? resource("能量", num(picked.energy)) : enemy.energy,
    armor: picked.armor ? num(picked.armor) : enemy.armor,
    skills,
    abilities,
    facts: extras,
    fields: pairs.filter((p) => keyForLabel(p.label) !== "name"),
    tags: [
      ...enemy.tags,
      ...(picked.affiliation && nonempty(picked.affiliation) ? [picked.affiliation] : []),
    ].filter((t, i, arr) => arr.indexOf(t) === i),
    portrait: enemy.portrait,
  };
}

export function enemyFromCharacter(character: Character): Enemy {
  const abilities: EnemyAbility[] = [
    ...character.cantrips.map((s) => ({ name: s.name, desc: s.desc })),
    ...character.spells.map((s) => ({
      name: s.name,
      desc: [s.desc, s.quickEffect && `快速 ${s.quickEffect}`, s.expertEffect && `專家 ${s.expertEffect}`]
        .filter(Boolean)
        .join(" · "),
    })),
    ...character.classTraits.map((t) => ({ name: t.name, desc: t.desc })),
  ].filter((a) => nonempty(a.name) || nonempty(a.desc));

  const facts: EnemyFact[] = [
    character.physique && { label: "體型", value: character.physique },
    character.height && { label: "身高", value: character.height },
    character.age && { label: "年齡", value: character.age },
    character.gender && { label: "性別", value: character.gender },
    character.weakness?.name && { label: "弱點", value: character.weakness.name },
  ].filter((f): f is EnemyFact => Boolean(f && f.value));

  const melee = character.weapons[0];
  return {
    id: character.tabId,
    name: character.name || character.tabId,
    tags: character.tags,
    portrait: character.portrait,
    hp: { ...character.hp, label: character.hp.label || "生命力" },
    energy: character.energy.max > 0 || character.energy.current > 0 ? character.energy : null,
    armor: character.armor,
    occupation: character.occupation,
    affiliation: character.affiliation,
    bio: character.bio,
    traits: character.traits,
    skills: character.attributes.map((a) => ({
      name: a.skillName || a.name,
      value: a.skillValue,
    })),
    weapons: character.weapons
      .filter((w) => nonempty(w.name))
      .map((w) => ({
        name: w.name,
        damage: w.damage || w.maxDamage,
        range: w.range,
      })),
    abilities,
    facts,
    melee: melee ? [melee.name, melee.damage || melee.maxDamage].filter(Boolean).join(" ") : "",
    ranged: "",
    dodge: "",
    weakness: character.weakness?.name ?? "",
    special: abilities[0]?.desc ?? "",
    fields: facts,
  };
}

function parseCatalog(grid: Grid): Enemy[] {
  const header = (grid[0] ?? []).map((c) => stripMarks(c));
  const iName = headerIndex(header, /名稱|名字|^name$/i);
  const iHp = headerIndex(header, /生命力|生命|HP|^hp$/i);
  const iArmor = headerIndex(header, /護甲|防禦|AC|armor/i);
  const iMelee = headerIndex(header, /近戰/);
  const iRanged = headerIndex(header, /遠程|遠距/);
  const iDodge = headerIndex(header, /回避|迴避/);
  const iWeak = headerIndex(header, /弱點/);
  const iSpecial = headerIndex(header, /特殊/);
  const iDesc = headerIndex(header, /描述|簡介|資料|備註/);
  const iImg = headerIndex(header, /圖|肖像|圖片|image|portrait/i);
  const iTag = headerIndex(header, /標籤|類型|種族|職業/);
  const iAff = headerIndex(header, /所屬|陣營|組織/);
  const out: Enemy[] = [];
  const seen = new Set<string>();
  for (let r = 1; r < grid.length; r += 1) {
    const name = stripMarks(at(grid, r, iName >= 0 ? iName : 0));
    if (!hasText(name) || /名稱|名字/.test(name)) continue;
    const id = slugId(name) || `e${r}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const hpRaw = iHp >= 0 ? at(grid, r, iHp) : "";
    const portrait = iImg >= 0 ? normalizeImageUrl(at(grid, r, iImg)) : firstImageUrl([grid[r] ?? []]);
    const pairs: EnemyFact[] = [];
    header.forEach((label, c) => {
      if (!label || SKIP_LABEL.test(label) || c === iName) return;
      const value = at(grid, r, c);
      if (!hasText(value)) return;
      pairs.push({ label, value: stripMarks(value) });
    });
    const base = emptyEnemy(id, name);
    out.push(
      applyPairs(
        {
          ...base,
          portrait,
          occupation: iTag >= 0 ? stripMarks(at(grid, r, iTag)) : "",
          affiliation: iAff >= 0 ? stripMarks(at(grid, r, iAff)) : "",
          melee: iMelee >= 0 ? stripMarks(at(grid, r, iMelee)) : "",
          ranged: iRanged >= 0 ? stripMarks(at(grid, r, iRanged)) : "",
          dodge: iDodge >= 0 ? stripMarks(at(grid, r, iDodge)) : "",
          weakness: iWeak >= 0 ? stripMarks(at(grid, r, iWeak)) : "",
          special: iSpecial >= 0 ? stripMarks(at(grid, r, iSpecial)) : "",
          bio: iDesc >= 0 ? at(grid, r, iDesc) : "",
          hp: resource("生命力", num(hpRaw), num(hpRaw)),
          armor: iArmor >= 0 ? num(at(grid, r, iArmor)) : 0,
          tags: iTag >= 0 && nonempty(at(grid, r, iTag)) ? [stripMarks(at(grid, r, iTag))] : [],
        },
        pairs,
      ),
    );
  }
  return out;
}

function parseDossier(tabId: string, grid: Grid): Enemy {
  const pairs = collectPairs(grid);
  const fallbackName =
    pairs.find((p) => keyForLabel(p.label) === "name")?.value ||
    at(grid, 0, 1) ||
    at(grid, 1, 1) ||
    tabId;
  const id = slugId(fallbackName) || slugId(tabId) || tabId;
  const base = emptyEnemy(id, stripMarks(fallbackName) || tabId);
  base.portrait = firstImageUrl(grid);
  return applyPairs(base, pairs);
}

export function parseEnemyTab(tabId: string, grid: Grid): Enemy {
  if (looksLikeCharacter(grid)) {
    try {
      const mapped = enemyFromCharacter(parseCharacter(tabId, grid));
      return {
        ...mapped,
        portrait: firstImageUrl(grid) ?? mapped.portrait,
        name: mapped.name || tabId,
      };
    } catch {
      /* fall through */
    }
  }
  return parseDossier(tabId, grid);
}

export function parseEnemySource(tabId: string, grid: Grid): Enemy[] {
  if (looksLikeCatalog(grid) && !looksLikeCharacter(grid)) {
    const rows = parseCatalog(grid);
    if (rows.length > 0) return rows;
  }
  return [parseEnemyTab(tabId, grid)];
}

export function isUsefulEnemy(enemy: Enemy): boolean {
  const name = enemy.name.trim();
  if (!name) return false;
  const generic = /^(工作表\d*|sheet\d*|gid0|敵人)$/i.test(name);
  if (!generic) return true;
  return (
    enemy.hp.max > 0 ||
    enemy.armor > 0 ||
    hasText(enemy.melee) ||
    hasText(enemy.ranged) ||
    hasText(enemy.bio) ||
    hasText(enemy.special) ||
    enemy.weapons.length > 0 ||
    enemy.skills.length > 0 ||
    enemy.abilities.length > 0 ||
    Boolean(enemy.portrait)
  );
}
