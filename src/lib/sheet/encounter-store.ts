import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  applyConfirmed,
  decideAccess,
  dropWeapon,
  findActor,
  previewAttack,
  seedSession,
  setEquipped,
  startRound,
  submitInitiative,
  wearArmor,
  wearWeapon,
  type AttackRequest,
  type LabActor,
  type LabSession,
} from "./encounter-rules.ts";

export function defaultLabFile() {
  return process.env.ENCOUNTER_LAB_FILE || join(process.cwd(), ".data", "encounter-lab.json");
}

export type LabFile = { version: 1; session: LabSession };

const tails = new Map<string, Promise<unknown>>();

function chain<T>(file: string, job: () => Promise<T>): Promise<T> {
  const prev = tails.get(file) ?? Promise.resolve();
  const run = prev.then(job, job);
  tails.set(file, run.then(() => undefined, () => undefined));
  return run;
}

async function readLab(file: string): Promise<LabFile | null> {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw) as LabFile;
    if (parsed.version !== 1 || !parsed.session) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeLab(file: string, data: LabFile) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(data));
  await rename(temp, file);
}

let failNextWrite = false;

/** Test hook: the next save throws after the decision, before the file changes. */
export function failNextLabWrite() {
  failNextWrite = true;
}

async function save(file: string, session: LabSession) {
  if (failNextWrite) {
    failNextWrite = false;
    throw new Error("網絡失敗，這次沒有寫入。");
  }
  await writeLab(file, { version: 1, session });
}

export async function loadLab(file: string) {
  return readLab(file);
}

export async function createLab(file: string) {
  return chain(file, async () => {
    const session = seedSession();
    await save(file, session);
    return session;
  });
}

function gate(userId: string, gm: boolean, row: LabActor) {
  if (!decideAccess(userId, gm, row)) return "沒有權限改這個角色。";
  return "";
}

export async function equipLab(file: string, userId: string, gm: boolean, actorId: string, action: { kind: "weapon" | "drop" | "armor" | "toggle"; templateId?: string; ap?: number; piece?: "armor" | "shield"; equipped?: boolean }) {
  return chain(file, async () => {
    const current = await readLab(file);
    if (!current) return { error: "測試場還沒有建立。" };
    const row = findActor(current.session, actorId);
    if (!row) return { error: "沒有這個測試角色。" };
    const denied = gate(userId, gm, row);
    if (denied) return { error: denied };
    const result = action.kind === "weapon"
      ? wearWeapon(row.character, action.templateId ?? "")
      : action.kind === "drop"
        ? dropWeapon(row.character, action.templateId ?? "")
        : action.kind === "armor"
          ? wearArmor(row.character, action.ap ?? 0)
          : setEquipped(row.character, action.piece ?? "armor", Boolean(action.equipped));
    if (result.character === row.character) return { error: result.note, session: current.session };
    const session = structuredClone(current.session);
    const next = findActor(session, actorId)!;
    next.character = result.character;
    next.rev += 1;
    session.rev += 1;
    await save(file, session);
    return { session, note: result.note };
  });
}

export async function zoneLab(file: string, userId: string, gm: boolean, actorId: string, zone: number) {
  return chain(file, async () => {
    const current = await readLab(file);
    if (!current) return { error: "測試場還沒有建立。" };
    const row = findActor(current.session, actorId);
    if (!row) return { error: "沒有這個測試角色。" };
    const denied = gate(userId, gm, row);
    if (denied) return { error: denied };
    const session = structuredClone(current.session);
    const next = findActor(session, actorId)!;
    next.zone = Math.max(0, Math.round(zone));
    next.rev += 1;
    session.rev += 1;
    await save(file, session);
    return { session };
  });
}

export async function initiativeLab(file: string, userId: string, gm: boolean, actorId: string, die: number | null) {
  return chain(file, async () => {
    const current = await readLab(file);
    if (!current) return { error: "測試場還沒有建立。" };
    const row = findActor(current.session, actorId);
    if (!row) return { error: "沒有這個測試角色。" };
    const denied = gate(userId, gm, row);
    if (denied) return { error: denied };
    const rolled = submitInitiative(row, die);
    if ("error" in rolled) return rolled;
    const session = structuredClone(current.session);
    const next = findActor(session, actorId)!;
    next.initiative = rolled.initiative;
    next.initiativeNote = rolled.note;
    next.rev += 1;
    session.rev += 1;
    await save(file, session);
    return { session, note: rolled.note };
  });
}

export async function roundLab(file: string, userId: string, gm: boolean) {
  return chain(file, async () => {
    if (!gm) return { error: "只有 GM 可以開始這一輪。" };
    if (!userId) return { error: "沒有登入。" };
    const current = await readLab(file);
    if (!current) return { error: "測試場還沒有建立。" };
    const started = startRound(current.session);
    if ("error" in started) return started;
    await save(file, started);
    return { session: started };
  });
}

export async function previewLab(file: string, request: AttackRequest) {
  const current = await readLab(file);
  if (!current) return { error: "測試場還沒有建立。" };
  return previewAttack(current.session, request);
}

export async function confirmLab(file: string, userId: string, gm: boolean, request: AttackRequest, at = Date.now()) {
  return chain(file, async () => {
    const current = await readLab(file);
    if (!current) return { error: "測試場還沒有建立。" };
    const prior = current.session.log.find((row) => row.id === request.id);
    if (prior) return { session: current.session, replay: true, record: prior };
    const attacker = findActor(current.session, request.attackerId);
    const target = findActor(current.session, request.targetId);
    if (!attacker || !target) return { error: "場次裡沒有這個人。" };
    const operator = request.side === "incoming" ? target : attacker;
    const denied = gate(userId, gm, operator);
    if (denied) return { error: denied };
    const applied = applyConfirmed(current.session, request, userId, at);
    if ("error" in applied) return applied;
    if (!applied.replay) await save(file, applied.session);
    return { session: applied.session, replay: applied.replay, preview: applied.preview };
  });
}

export function labBytes(session: LabSession) {
  return JSON.stringify({ version: 1, session });
}
