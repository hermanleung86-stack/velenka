import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  SHEET_LAB_ID,
  SHEET_LAB_OWNER,
  applySheetAction,
  freshSheetCharacter,
  sheetAccess,
  type SheetAction,
} from "./sheet-play.ts";
import type { Character } from "./types.ts";

export function defaultSheetLabFile() {
  return process.env.SHEET_LAB_FILE || join(process.cwd(), ".data", "sheet-lab.json");
}

export type SheetCard = {
  ownerId: string;
  rev: number;
  applied: Record<string, true>;
  character: Character;
};

export type SheetLabFile = { version: 1; cards: Record<string, SheetCard> };

const tails = new Map<string, Promise<unknown>>();

function chain<T>(file: string, job: () => Promise<T>): Promise<T> {
  const prev = tails.get(file) ?? Promise.resolve();
  const run = prev.then(job, job);
  tails.set(file, run.then(() => undefined, () => undefined));
  return run;
}

export function seedSheetLab(): SheetLabFile {
  return {
    version: 1,
    cards: {
      [SHEET_LAB_ID]: {
        ownerId: SHEET_LAB_OWNER,
        rev: 1,
        applied: {},
        character: freshSheetCharacter(),
      },
    },
  };
}

async function readLab(file: string): Promise<SheetLabFile | null> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw) as SheetLabFile;
    if (parsed.version !== 1 || !parsed.cards) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeLab(file: string, data: SheetLabFile) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(data));
  await rename(temp, file);
}

let failNextWrite = false;

export function failNextSheetWrite() {
  failNextWrite = true;
}

async function save(file: string, data: SheetLabFile) {
  if (failNextWrite) {
    failNextWrite = false;
    throw new Error("網絡失敗，這次沒有寫入。");
  }
  await writeLab(file, data);
}

function stamped(character: Character, rev: number) {
  return {
    ...character,
    sheetLabRev: rev,
    traits: character.traits ?? [],
    tags: character.tags ?? [],
    personality: character.personality ?? [],
    cantrips: character.cantrips ?? [],
    classTraits: character.classTraits ?? [],
    subordinates: character.subordinates ?? [],
    relationships: character.relationships ?? [],
    quickActions: character.quickActions ?? [],
    reactions: character.reactions ?? [],
    socialActions: character.socialActions ?? [],
    items: character.items ?? [],
    specialties: character.specialties ?? [],
  };
}

export async function loadSheetLab(file: string) {
  const found = await readLab(file);
  if (found) return found;
  const seeded = seedSheetLab();
  await save(file, seeded);
  return seeded;
}

export async function loadSheetForPage(id: string) {
  const data = await loadSheetLab(defaultSheetLabFile());
  const row = data.cards[id];
  const card = row?.character;
  if (!card || !row) return null;
  return stamped(card, row.rev);
}

export async function viewSheetLab(file: string, id: string, userId: string, gm: boolean, ticket: string) {
  const data = await loadSheetLab(file);
  const card = data.cards[id];
  if (!card) return null;
  return {
    mine: sheetAccess(userId, gm, ticket, card.ownerId),
    rev: card.rev,
    name: card.character.name,
    ownerId: card.ownerId,
  };
}

export async function commitSheet(
  file: string,
  userId: string,
  gm: boolean,
  ticket: string,
  input: { id: string; rev: number; action: SheetAction },
) {
  return chain(file, async () => {
    const current = await loadSheetLab(file);
    const card = current.cards[input.id];
    if (!card) return { error: "找不到測試角色。" };
    if (!sheetAccess(userId, gm, ticket, card.ownerId)) {
      return { error: "只有這個角色的主人或 GM 能改。" };
    }
    if (card.applied[input.action.id]) {
      return { character: stamped(card.character, card.rev), rev: card.rev, replay: true, note: "同一筆已經記過。" };
    }
    if (input.rev !== card.rev) {
      return { error: "版本不符，這次整筆沒有寫入。", character: stamped(card.character, card.rev), rev: card.rev };
    }
    const result = applySheetAction(card.character, input.action, card.applied);
    if ("error" in result) return { error: result.error, character: stamped(card.character, card.rev), rev: card.rev };
    if (result.replay) return { character: stamped(card.character, card.rev), rev: card.rev, replay: true, note: result.note };
    const nextRev = card.rev + 1;
    const next: SheetLabFile = {
      ...current,
      cards: {
        ...current.cards,
        [input.id]: { ...card, rev: nextRev, applied: result.applied, character: result.character },
      },
    };
    await save(file, next);
    return { character: stamped(result.character, nextRev), rev: nextRev, note: result.note, replay: false };
  });
}
