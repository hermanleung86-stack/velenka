export type CitizenShape = "gen" | "research" | "martyr" | "six" | "plain8";

export type StratumRow = {
  id: string;
  label: string;
  letter: string;
  shape: CitizenShape;
  match: string;
};

const SHAPES: CitizenShape[] = ["gen", "research", "martyr", "six", "plain8"];

/** 空的 match 是沒對上時的預設。平民放最後。 */
export const DEFAULT_STRATA: StratumRow[] = [
  { id: "noble", label: "貴族", letter: "a", shape: "gen", match: "貴族" },
  { id: "elite", label: "精英", letter: "e", shape: "research", match: "菁英|精英" },
  { id: "official", label: "官員", letter: "g", shape: "six", match: "官" },
  { id: "rich", label: "富人", letter: "c", shape: "six", match: "富|香戶|商" },
  { id: "army", label: "軍隊", letter: "m", shape: "martyr", match: "軍" },
  { id: "enforcer", label: "執法隊", letter: "j", shape: "six", match: "執法|警官|警察|邊防" },
  { id: "hill", label: "山民", letter: "b", shape: "six", match: "山" },
  { id: "poor", label: "貧民", letter: "", shape: "plain8", match: "貧|賤|低下|底層" },
  { id: "inhuman", label: "非人類", letter: "c", shape: "six", match: "非人|妖|鬼|獸人|精靈|魔物" },
  { id: "common", label: "平民", letter: "c", shape: "six", match: "" },
];

const LEGACY: Record<string, { letter: string; shape: CitizenShape; mark: number }> = {
  "01": { letter: "a", shape: "gen", mark: 1 },
  "02": { letter: "e", shape: "research", mark: 0 },
  "03": { letter: "g", shape: "six", mark: 0 },
  "12": { letter: "c", shape: "six", mark: 0 },
  "10": { letter: "c", shape: "six", mark: 0 },
  "60": { letter: "b", shape: "six", mark: 0 },
  "80": { letter: "", shape: "plain8", mark: 0 },
  "90": { letter: "c", shape: "six", mark: 0 },
};

export function shapeUsesMark(shape: CitizenShape) {
  return shape === "gen" || shape === "research" || shape === "martyr";
}

export function markLabel(shape: CitizenShape) {
  if (shape === "gen") return "世代";
  if (shape === "research") return "研究成果";
  if (shape === "martyr") return "烈士";
  return "";
}

function asShape(value: unknown): CitizenShape | "" {
  return SHAPES.includes(value as CitizenShape) ? (value as CitizenShape) : "";
}

function letterOf(value: unknown) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 1);
}

function pad(value: string | number, len: number) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return (digits || "0").slice(-len).padStart(len, "0");
}

function serialLen(shape: CitizenShape) {
  if (shape === "gen" || shape === "martyr") return 4;
  if (shape === "research") return 3;
  if (shape === "plain8") return 8;
  return 6;
}

export function formatCitizen(row: Pick<StratumRow, "letter" | "shape">, mark: number, serial: string) {
  const letter = row.shape === "plain8" ? "" : letterOf(row.letter);
  const front = Math.max(0, Math.round(Number(mark) || 0));
  if (row.shape === "gen" || row.shape === "martyr") return `${letter}${pad(front, 2)}-${pad(serial, 4)}`;
  if (row.shape === "research") return `${letter}${pad(front, 3)}-${pad(serial, 3)}`;
  if (row.shape === "plain8") return pad(serial, 8);
  return `${letter}${pad(serial, 6)}`;
}

export function cleanStrata(raw: unknown): StratumRow[] {
  if (!Array.isArray(raw)) return DEFAULT_STRATA.map((row) => ({ ...row }));
  const out: StratumRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<StratumRow> & { code?: string };
    const label = String(row.label ?? "").trim().slice(0, 12);
    if (!label) continue;
    const legacy = LEGACY[String(row.code ?? "").replace(/\D/g, "").slice(0, 2).padStart(2, "0")];
    let shape = asShape(row.shape) || legacy?.shape || "";
    let letter = letterOf(row.letter);
    if (!letter && legacy) letter = legacy.letter;
    if (!shape) shape = letter ? "six" : "plain8";
    if (shape === "plain8") letter = "";
    out.push({
      id: String(row.id ?? label).trim().slice(0, 24) || label,
      label,
      letter,
      shape,
      match: String(row.match ?? "").trim().slice(0, 80),
    });
    if (out.length >= 16) break;
  }
  if (!out.some((row) => !row.match)) out.push({ id: "common", label: "平民", letter: "c", shape: "six", match: "" });
  return out.length ? out : DEFAULT_STRATA.map((row) => ({ ...row }));
}

export function stratumFor(origin: string, table: StratumRow[] = DEFAULT_STRATA) {
  const text = origin.trim();
  const rows = cleanStrata(table);
  for (const row of rows) {
    if (!row.match) continue;
    try {
      if (new RegExp(row.match).test(text)) return row;
    } catch {
      if (text.includes(row.match)) return row;
    }
  }
  return rows.find((row) => !row.match) || rows[rows.length - 1] || DEFAULT_STRATA[DEFAULT_STRATA.length - 1]!;
}

function hashSerial(tabId: string, len: number) {
  let hash = 2166136261;
  for (const ch of tabId.trim().toLowerCase() || "x") {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const span = 10 ** len;
  const floor = 10 ** (len - 1);
  return String(((hash >>> 0) % (span - floor)) + floor);
}

type Parsed = { letter: string; mark: number; serial: string; kind: CitizenShape };

export function parseCitizen(value: unknown): Parsed | null {
  const raw = String(value ?? "").trim().toLowerCase();
  const legacy = raw.match(/^v(\d{2})-?(\d{4})$/);
  if (legacy) {
    const mapped = LEGACY[legacy[1]!];
    if (!mapped) return null;
    return { letter: mapped.letter, mark: mapped.mark, serial: legacy[2]!, kind: mapped.shape };
  }
  const pair2 = raw.match(/^([a-z])(\d{2})-(\d{4})$/);
  if (pair2) {
    const shape: CitizenShape = pair2[1] === "m" ? "martyr" : "gen";
    return { letter: pair2[1], mark: Number(pair2[2]), serial: pair2[3], kind: shape };
  }
  const pair3 = raw.match(/^([a-z])(\d{3})-(\d{3})$/);
  if (pair3) return { letter: pair3[1], mark: Number(pair3[2]), serial: pair3[3], kind: "research" };
  const six = raw.match(/^([a-z])(\d{6})$/);
  if (six) return { letter: six[1], mark: 0, serial: six[2], kind: "six" };
  const plain = raw.match(/^(\d{8})$/);
  if (plain) return { letter: "", mark: 0, serial: plain[1], kind: "plain8" };
  return null;
}

export function canonicalCitizenId(value: unknown) {
  const parsed = parseCitizen(value);
  if (!parsed) return "";
  return formatCitizen({ letter: parsed.letter, shape: parsed.kind }, parsed.mark, parsed.serial);
}

export function validCitizenId(value: unknown) {
  return Boolean(canonicalCitizenId(value));
}

export function makeCitizenId(origin: string, tabId: string, table?: StratumRow[]) {
  const row = stratumFor(origin, table);
  const mark = row.shape === "gen" ? 1 : 0;
  return formatCitizen(row, mark, hashSerial(tabId, serialLen(row.shape)));
}

export function citizenOf(origin: string, tabId: string, stored?: string | null, table?: StratumRow[]) {
  return canonicalCitizenId(stored) || makeCitizenId(origin, tabId, table);
}

/** 階層改了之後，字母跟著出身變。世代、研究、烈士和後面的編號留著。 */
export function retargetCitizen(origin: string, tabId: string, stored: string | null | undefined, table: StratumRow[]) {
  const row = stratumFor(origin, table);
  const parsed = parseCitizen(stored);
  const serial = parsed?.serial || hashSerial(tabId, serialLen(row.shape));
  let mark = row.shape === "gen" ? 1 : 0;
  if (parsed && shapeUsesMark(row.shape) && (parsed.kind === row.shape || parsed.letter === row.letter)) {
    mark = parsed.mark;
  }
  return formatCitizen(row, mark, serial);
}
