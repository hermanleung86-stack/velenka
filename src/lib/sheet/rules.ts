import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { readHubCharacter, writeHubCharacter, listHubCharacters, ensureHubLoaded } from "./hub.ts";
import { wearLook } from "./upgrade.ts";
import { defaultPartTune, normalizePartTune, normalizePartBase, normalizePartRates, partMaxes, partsForCharacter, setPartBase, setPartRates, setPartTune, marksForCaps, type PartHpBase, type PartRates, type PartTune } from "./vitals.ts";
import type { StressTune } from "./stress-break.ts";
import { savePlaySnapshot } from "./play-db.ts";
import { cleanStrata, retargetCitizen, canonicalCitizenId, type StratumRow } from "./citizen.ts";
import { cleanStratumSkills, type StratumSkillBook } from "./stratum-skills.ts";
import { FIGURE_MAX, normalizeCutMotions, normalizeDollIdles, normalizeHpOpen, normalizeOpenDances } from "./figures.ts";
import { sessionMiddleware } from "./session.ts";

function safeJson(raw: string | null) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export type HpMode = "normal" | "parts";

export const DEFAULT_COLORS = [
  "#f6f1e7",
  "#f3e2b8",
  "#efe6d6",
  "#f4f7f6",
  "#d5e4ea",
  "#edd9d4",
  "#f0d5c4",
  "#dce6cf",
  "#e7dcc4",
  "#ffffff",
];

export const DEFAULT_FONTS = [
  '"Noto Serif TC", serif',
  '"Noto Sans TC", sans-serif',
  '"Ma Shan Zheng", cursive',
  "Cinzel, serif",
  '"Cormorant Garamond", serif',
  '"Playfair Display", serif',
  '"Great Vibes", cursive',
  'KaiTi, "Kaiti TC", serif',
  "ui-monospace, monospace",
  '"PingFang TC", "Microsoft JhengHei", sans-serif',
];

export type GameRules = {
  hpMode: HpMode;
  hpFigure: number;
  hpOpen: number[];
  hpBySeries: boolean;
  hpIdles: string[];
  hpDances: string[];
  hpCut: string[];
  hpJoints: "1.5" | "2.0";
  fxPortrait: boolean;
  fxPortraitStress: boolean;
  fxHp: boolean;
  fxStress: boolean;
  dollFaceOn: boolean;
  hurtDebuff: string;
  crippleDebuff: string;
  partTune: PartTune;
  partBase: PartHpBase;
  partRates: PartRates;
  stressTune: StressTune;
  colors: string[];
  fonts: string[];
  strata: StratumRow[];
  stratumSkills: StratumSkillBook[];
  gachaKinds: string[];
  gmEdit: boolean;
  surface: Record<string, string>;
};

export const GACHA_KINDS = ["表情", "髮型", "帽子", "衣服", "外套", "動作", "鞋子", "飾物", "套裝", "人仔"] as const;

function readSurface(raw: string) {
  const out: Record<string, string> = {};
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return out;
    for (const [key, value] of Object.entries(parsed)) {
      if (key.length > 40 || typeof value !== "string") continue;
      const text = value.trim().slice(0, 200);
      if (text) out[key] = text;
    }
  } catch {
    /* keep empty */
  }
  return out;
}

export function normalizeGachaKinds(value: unknown) {
  const allowed = new Set<string>(GACHA_KINDS);
  if (!Array.isArray(value)) return [...GACHA_KINDS];
  const next = value.map((row) => String(row)).filter((row) => allowed.has(row));
  return [...new Set(next)];
}

export const DEFAULT_HURT = "受傷：該部位檢定 −1";
export const DEFAULT_CRIPPLE = "重傷：該部位不能使用，相關檢定 −2";

function cleanColor(value: string, fallback: string) {
  const text = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : fallback;
}

function pad10(rows: string[], fallback: string[]) {
  const next = rows.slice(0, 10);
  while (next.length < 10) next.push(fallback[next.length] ?? fallback[0]!);
  return next;
}

async function ensureTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists game_rules (
      key text primary key,
      value text not null
    )`,
  );
}

async function readValue(key: string) {
  await ensureTable();
  const sql = await getSql();
  const rows = await sql.query<{ value: string }>(`select value from game_rules where key = $1`, [key]);
  return rows[0]?.value ?? "";
}

async function writeValue(key: string, value: string) {
  await ensureTable();
  const sql = await getSql();
  await sql.query(
    `insert into game_rules (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, value],
  );
}

export async function readGameRules(): Promise<GameRules> {
  const modeRaw = await readValue("hpMode");
  const figureRaw = Number(await readValue("hpFigure"));
  let hpOpen = normalizeHpOpen(undefined);
  try {
    const raw = await readValue("hpOpen");
    if (raw) hpOpen = normalizeHpOpen(JSON.parse(raw));
  } catch {
    hpOpen = normalizeHpOpen(undefined);
  }
  const hurtDebuff = (await readValue("hurtDebuff")).trim() || DEFAULT_HURT;
  const crippleDebuff = (await readValue("crippleDebuff")).trim() || DEFAULT_CRIPPLE;
  let partTune = defaultPartTune();
  let partBase = normalizePartBase(undefined);
  let partRates = normalizePartRates(undefined);
  let stressTune: StressTune | null = null;
  try {
    const raw = await readValue("partTune");
    if (raw) partTune = normalizePartTune(JSON.parse(raw));
  } catch {
    partTune = defaultPartTune();
  }
  try {
    const raw = await readValue("partBase");
    if (raw) partBase = normalizePartBase(JSON.parse(raw));
  } catch {
    partBase = normalizePartBase(undefined);
  }
  try {
    const raw = await readValue("partRates");
    if (raw) partRates = normalizePartRates(JSON.parse(raw));
  } catch {
    partRates = normalizePartRates(undefined);
  }
  try {
    const raw = await readValue("stressTune");
    if (raw) {
      const { normalizeStressTune, setStressTune } = await import("./stress-break.ts");
      stressTune = normalizeStressTune(JSON.parse(raw));
      setStressTune(stressTune);
    }
  } catch {
    stressTune = null;
  }
  setPartTune(partTune);
  setPartBase(partBase);
  setPartRates(partRates);
  if (!stressTune) {
    const { defaultStressTune, setStressTune } = await import("./stress-break.ts");
    stressTune = defaultStressTune();
    setStressTune(stressTune);
  }
  const paletteRaw = await readValue("palette");
  const strataRaw = await readValue("strata");
  let strata = cleanStrata(undefined);
  if (strataRaw) {
    try {
      strata = cleanStrata(JSON.parse(strataRaw));
    } catch {
      strata = cleanStrata(undefined);
    }
  }
  let stratumSkills = cleanStratumSkills(undefined);
  try {
    const raw = await readValue("stratumSkills");
    if (raw) stratumSkills = cleanStratumSkills(JSON.parse(raw));
  } catch {
    stratumSkills = cleanStratumSkills(undefined);
  }
  let colors = DEFAULT_COLORS;
  let fonts = DEFAULT_FONTS;
  if (paletteRaw) {
    try {
      const parsed = JSON.parse(paletteRaw) as { colors?: string[]; fonts?: string[] };
      if (Array.isArray(parsed.colors)) {
        colors = pad10(
          parsed.colors.map((row, i) => cleanColor(String(row), DEFAULT_COLORS[i] ?? "#f6f1e7")),
          DEFAULT_COLORS,
        );
      }
      if (Array.isArray(parsed.fonts)) {
        fonts = pad10(
          parsed.fonts.map((row, i) => String(row).trim().slice(0, 160) || DEFAULT_FONTS[i] || "serif"),
          DEFAULT_FONTS,
        );
      }
    } catch {
      /* keep defaults */
    }
  }
  let gachaKinds: string[] = [...GACHA_KINDS];
  try {
    const raw = await readValue("gachaKinds");
    if (raw) gachaKinds = normalizeGachaKinds(JSON.parse(raw));
  } catch {
    gachaKinds = [...GACHA_KINDS];
  }
  const hpCut = normalizeCutMotions(safeJson(await readValue("hpCut")));
  const cut = new Set(hpCut);
  return {
    hpMode: modeRaw === "parts" ? "parts" : "normal",
    hpFigure: Number.isInteger(figureRaw) && figureRaw >= 0 && figureRaw <= FIGURE_MAX ? figureRaw : 0,
    hpOpen: hpOpen.filter((index) => index >= 0),
    hpBySeries: (await readValue("hpBySeries")) !== "0",
    hpIdles: normalizeDollIdles(await readValue("hpIdles")).filter((id) => !cut.has(id)),
    hpDances: normalizeOpenDances(safeJson(await readValue("hpDances"))).filter((id) => !cut.has(id)),
    hpCut,
    hpJoints: (await readValue("hpJoints")) === "2.0" ? "2.0" : "1.5",
    fxPortrait: (await readValue("fxPortrait")) !== "0",
    fxPortraitStress: (await readValue("fxPortraitStress")) !== "0",
    fxHp: (await readValue("fxHp")) !== "0",
    fxStress: (await readValue("fxStress")) !== "0",
    dollFaceOn: (await readValue("dollFaceOn")) !== "0",
    hurtDebuff: hurtDebuff.slice(0, 80),
    crippleDebuff: crippleDebuff.slice(0, 80),
    partTune,
    partBase,
    partRates,
    stressTune,
    colors,
    fonts,
    strata,
    stratumSkills,
    gachaKinds,
    gmEdit: (await readValue("gmEdit")) === "1",
    surface: readSurface(await readValue("surface")),
  };
}

export const getRulesFn = createServerFn({ method: "GET" }).handler(async () => readGameRules());

export const setGmEditFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ on: z.boolean(), clerkPin: z.string().max(80).optional() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    await writeValue("gmEdit", data.on ? "1" : "0");
    return readGameRules();
  });

export const setSurfaceFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ key: z.string().min(1).max(80), value: z.string().max(400), clerkPin: z.string().max(80).optional() }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    const current = readSurface(await readValue("surface"));
    const value = data.value.trim().slice(0, 400);
    if (value) current[data.key] = value;
    else delete current[data.key];
    await writeValue("surface", JSON.stringify(current));
    return readGameRules();
  });

export const setHpDeskFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      mode: z.enum(["normal", "parts"]),
      figure: z.number().int().min(0).max(FIGURE_MAX),
      open: z.array(z.number().int().min(0).max(FIGURE_MAX)).max(80).optional(),
      bySeries: z.boolean().optional(),
      idles: z.array(z.string().max(24)).max(40).optional(),
      dances: z.array(z.string().max(24)).max(20).optional(),
      cut: z.array(z.string().max(24)).max(40).optional(),
      joints: z.enum(["1.5", "2.0"]).optional(),
      fxPortrait: z.boolean().optional(),
      fxPortraitStress: z.boolean().optional(),
      fxHp: z.boolean().optional(),
      fxStress: z.boolean().optional(),
      dollFaceOn: z.boolean().optional(),
      hurtDebuff: z.string().max(80),
      crippleDebuff: z.string().max(80),
      partTune: z.record(z.string(), z.union([z.number(), z.boolean()])).optional(),
      partBase: z.record(z.string(), z.object({ normal: z.number(), yellow: z.number() })).optional(),
      partRates: z.object({ bodyPercent: z.number(), guardPercent: z.number() }).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const prev = await readGameRules();
    await writeValue("hpMode", data.mode);
    await writeValue("hpFigure", String(data.figure));
    if (data.open) await writeValue("hpOpen", JSON.stringify(normalizeHpOpen(data.open)));
    if (typeof data.bySeries === "boolean") await writeValue("hpBySeries", data.bySeries ? "1" : "0");
    const cut = Array.isArray(data.cut) ? normalizeCutMotions(data.cut) : normalizeCutMotions(safeJson(await readValue("hpCut")));
    if (Array.isArray(data.cut)) await writeValue("hpCut", JSON.stringify(cut));
    if (data.idles) await writeValue("hpIdles", JSON.stringify(normalizeDollIdles(JSON.stringify(data.idles)).filter((id) => !cut.includes(id))));
    if (data.dances) await writeValue("hpDances", JSON.stringify(normalizeOpenDances(data.dances).filter((id) => !cut.includes(id))));
    if (data.joints) await writeValue("hpJoints", data.joints);
    if (typeof data.fxPortrait === "boolean") await writeValue("fxPortrait", data.fxPortrait ? "1" : "0");
    if (typeof data.fxPortraitStress === "boolean") await writeValue("fxPortraitStress", data.fxPortraitStress ? "1" : "0");
    if (typeof data.fxHp === "boolean") await writeValue("fxHp", data.fxHp ? "1" : "0");
    if (typeof data.fxStress === "boolean") await writeValue("fxStress", data.fxStress ? "1" : "0");
    if (typeof data.dollFaceOn === "boolean") await writeValue("dollFaceOn", data.dollFaceOn ? "1" : "0");
    await writeValue("hurtDebuff", data.hurtDebuff.trim() || DEFAULT_HURT);
    await writeValue("crippleDebuff", data.crippleDebuff.trim() || DEFAULT_CRIPPLE);
    if (data.partTune) await writeValue("partTune", JSON.stringify(normalizePartTune(data.partTune)));
    if (data.partBase) {
      const nextBase = normalizePartBase(data.partBase);
      await writeValue("partBase", JSON.stringify(nextBase));
      setPartBase(nextBase);
    }
    if (data.partRates) {
      const nextRates = normalizePartRates(data.partRates);
      await writeValue("partRates", JSON.stringify(nextRates));
      setPartRates(nextRates);
    }
    const baseChanged = data.partBase
      ? JSON.stringify(normalizePartBase(data.partBase)) !== JSON.stringify(prev.partBase)
      : false;
    const ratesChanged = data.partRates
      ? JSON.stringify(normalizePartRates(data.partRates)) !== JSON.stringify(prev.partRates)
      : false;
    if (data.mode === "parts" && (prev.hpMode !== "parts" || baseChanged || ratesChanged)) {
      await refitPartCharacters();
    }
    return readGameRules();
  });

export const setGachaDeskFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ kinds: z.array(z.string().max(8)).max(12) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await writeValue("gachaKinds", JSON.stringify(normalizeGachaKinds(data.kinds)));
    return readGameRules();
  });

export const setStressDeskFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      stressTune: z.record(
        z.string(),
        z.object({
          title: z.string().max(16),
          detail: z.string().max(80),
          penalty: z.number().int().min(-8).max(0),
        }),
      ),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const { normalizeStressTune } = await import("./stress-break.ts");
    await writeValue("stressTune", JSON.stringify(normalizeStressTune(data.stressTune)));
    return readGameRules();
  });

export const setHpModeFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ mode: z.enum(["normal", "parts"]) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await readGameRules();
    await ensureHubLoaded();
    await writeValue("hpMode", data.mode);
    if (data.mode === "parts") await refitPartCharacters();
    return readGameRules();
  });

async function refitPartCharacters() {
  await ensureHubLoaded();
  const at = Date.now();
  for (const character of listHubCharacters()) {
    if (character.vitalsFormula === 3) continue;
    const fit = partsForCharacter(character);
    const next = {
      ...character,
      parts: fit.parts,
      partMarks: marksForCaps(fit.parts, fit.caps),
      hp: { ...character.hp, current: fit.current, max: fit.max },
    };
    writeHubCharacter(next, "play", at, { replaceCard: true });
    await savePlaySnapshot(next, at);
  }
}

const StratumInput = z.object({
  id: z.string().max(24),
  label: z.string().min(1).max(12),
  letter: z.string().max(2),
  shape: z.enum(["gen", "research", "martyr", "six", "plain8"]),
  match: z.string().max(80),
});

export const setStrataFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ rows: z.array(StratumInput).min(1).max(16) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const strata = cleanStrata(data.rows);
    await writeValue("strata", JSON.stringify(strata));
    await ensureHubLoaded();
    const at = Date.now();
    for (const character of listHubCharacters()) {
      const citizenId = retargetCitizen(character.origin || "", character.tabId, character.citizenId, strata);
      if (citizenId === character.citizenId) continue;
      writeHubCharacter({ ...character, citizenId }, "play", at, { replaceCard: true });
    }
    return readGameRules();
  });

const SkillInput = z.object({
  name: z.string().min(1).max(16),
  desc: z.string().max(240),
  tone: z.enum(["背景", "正", "半", "負"]),
});

export const setStratumSkillsFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      books: z.array(z.object({ id: z.string().min(1).max(24), skills: z.array(SkillInput).max(12) })).max(16),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await writeValue("stratumSkills", JSON.stringify(cleanStratumSkills(data.books)));
    return readGameRules();
  });

export const listCitizensFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureHubLoaded();
  return listHubCharacters()
    .map((character) => ({
      tabId: character.tabId,
      name: character.name,
      origin: character.origin || "",
      citizenId: canonicalCitizenId(character.citizenId) || "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
});

export const setCitizenFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), citizenId: z.string().min(6).max(16) }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const citizenId = canonicalCitizenId(data.citizenId);
    if (!citizenId) throw new Error("公民號碼格式不對");
    await ensureHubLoaded();
    const row = readHubCharacter(data.id);
    if (!row) throw new Error("找不到角色");
    writeHubCharacter({ ...row.character, citizenId }, "play", Date.now(), { replaceCard: true });
    return { ok: true, citizenId };
  });

const PaletteInput = z.object({
  colors: z.array(z.string().max(20)).length(10),
  fonts: z.array(z.string().max(160)).length(10),
});

export const setPaletteFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(PaletteInput)
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const colors = data.colors.map((row, i) => cleanColor(row, DEFAULT_COLORS[i] ?? "#f6f1e7"));
    const fonts = data.fonts.map((row, i) => row.trim().slice(0, 160) || DEFAULT_FONTS[i] || "serif");
    await writeValue("palette", JSON.stringify({ colors, fonts }));
    return readGameRules();
  });

export const setPortraitStyleFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      id: z.string().min(1).max(80),
      inkIndex: z.number().int().min(-1).max(9),
      fontIndex: z.number().int().min(-1).max(9),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    await ensureHubLoaded();
    const row = readHubCharacter(data.id);
    if (!row) throw new Error("找不到角色");
    const next = wearLook(row.character, { inkIndex: data.inkIndex, fontIndex: data.fontIndex });
    writeHubCharacter(next, "play", Date.now(), { replaceCard: true });
    return { ok: true };
  });

export const listCardStylesFn = createServerFn({ method: "GET" }).handler(async () => {
  await ensureHubLoaded();
  return listHubCharacters().map((character) => ({
    tabId: character.tabId,
    name: character.name,
    inkIndex: character.downtime?.look?.inkIndex ?? -1,
    fontIndex: character.downtime?.look?.fontIndex ?? -1,
  }));
});

export function healParts(max: number) {
  return partMaxes(max);
}
