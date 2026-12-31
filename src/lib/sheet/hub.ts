// Recovered from the last production bundle after an accidental overwrite.
// @ts-nocheck
import { canonicalCitizenId, makeCitizenId, validCitizenId } from "./citizen.ts";
import { clampMorale, cleanDollTalk, normalizeGmChecks, normalizeMoraleAxes, realRelationships } from "./parse.ts";
import { needsCoreRebuild } from "./core-rebuild.ts";
import { applyFormulaVitals } from "./vitals.ts";
import { FIGURE_MAX, cleanDollDance, cleanDollLook } from "./figures.ts";
import { seedHubState } from "./hub-seed.ts";
import type { Character, Resource } from "./types.ts";

export type HubEntry = {
  character: Character;
  updatedAt: number;
  source: "play" | "sheet";
  sheetAt?: number;
};

export type HubState = {
  sheetOpen: boolean;
  pulledAt: number;
  playAt: number;
  wipeAt?: number;
  entries: Record<string, HubEntry>;
};

export type HubCard = {
  tabId: string;
  name: string;
  occupation: string;
  portrait: string | null;
  hp: Resource;
  energy: Resource;
  stress: Resource;
  leadership: Resource;
  /** Morale 士氣：預設 0，clamp 0..99，冇 max。 */
  morale: number;
  /** Morale 四軸（守法／自由／善良／邪惡）：各預設 0，clamp 0..99。 */
  moraleAxes: { lawful: number; free: number; good: number; evil: number };
  /** GM 手動標記 5 格，隊伍頁 checkbox 用。 */
  gmChecks: boolean[];
  /** 性格：character.personality + traits 合併去重，空就唔顯示。 */
  personality: string[];
  /** 階層（character.origin），空就唔顯示。 */
  origin: string;
  /** 背包：物品／武器／防具名同簡短資料，隊伍頁 popup 用。 */
  inventory: {
    items: string[];
    weapons: { name: string; detail: string }[];
    armors: { name: string; detail: string }[];
  };
  source: "play" | "sheet";
  updatedAt: number;
  storyUnlocked: boolean;
};

export type HubView = {
  sheetOpen: boolean;
  pulledAt: number;
  playAt: number;
  count: number;
  cards: HubCard[];
};

var fsPromise = null;
function io() {
	fsPromise ??= import("node:fs/promises");
	return fsPromise;
}
function join(...parts) {
	let abs = false;
	const segments = [];
	for (const part of parts) {
		if (!part) continue;
		if (part.startsWith("/")) {
			abs = true;
			segments.length = 0;
		}
		for (const bit of part.split("/")) {
			if (!bit || bit === ".") continue;
			if (bit === "..") segments.pop();
			else segments.push(bit);
		}
	}
	return (abs ? "/" : "") + segments.join("/");
}
function cwdDir() {
	try {
		if (typeof process !== "undefined" && typeof process.cwd === "function") {
			const cwd = process.cwd();
			if (cwd && cwd !== "/") return cwd;
		}
	} catch {}
	return "/workspace";
}
function nodeFsSync() {
	try {
		const getter = process.getBuiltinModule;
		if (typeof getter !== "function") return null;
		return getter("node:fs");
	} catch {
		return null;
	}
}
function resolveDataRoot() {
	const g = globalThis;
	if (g.__velenkaDataRoot__) return g.__velenkaDataRoot__;
	const fs = nodeFsSync();
	const candidates = [
		join(cwdDir(), ".data"),
		"/workspace/.data",
		"/tmp/velenka-data"
	];
	if (fs) for (const dir of candidates) try {
		fs.mkdirSync(join(dir, "hub", "cards"), { recursive: true });
		if (fs.existsSync(join(dir, "hub", "cards"))) {
			g.__velenkaDataRoot__ = dir;
			return dir;
		}
	} catch {}
	g.__velenkaDataRoot__ = candidates[0];
	return g.__velenkaDataRoot__;
}
function hubPaths() {
	const root = resolveDataRoot();
	return {
		hubFile: join(root, "velenka-hub.json"),
		hubTmp: join(root, "velenka-hub.tmp"),
		hubBak: join(root, "velenka-hub.bak.json"),
		cardDir: join(root, "hub", "cards"),
		indexFile: join(root, "hub", "index.json")
	};
}
var SEED_DIR = join(cwdDir(), "src/data/hub/cards");
var ALIAS_TAB_IDS = /* @__PURE__ */ new Set([
	"waffle",
	"ff",
	"herman",
	"wai",
	"mavis",
	"eva"
]);
var g = globalThis;
function emptyHub() {
	return {
		sheetOpen: false,
		pulledAt: 0,
		playAt: 0,
		wipeAt: 0,
		entries: {}
	};
}
function keyOf(id) {
	return id.trim().toLowerCase();
}
function deletedSet() {
	g.__velenkaDeleted__ ??= new Set();
	return g.__velenkaDeleted__;
}
function deletedFile() {
	return join(resolveDataRoot(), "hub", "deleted.json");
}
async function loadDeletedIds() {
	const set = deletedSet();
	try {
		const raw = JSON.parse(await (await io()).readFile(deletedFile(), "utf8"));
		if (Array.isArray(raw)) {
			for (const id of raw) if (typeof id === "string" && id.trim()) set.add(keyOf(id));
		}
	} catch {}
	try {
		for (const id of await (await hubDb()).listDeletedHubCards()) set.add(keyOf(id));
	} catch {}
	return set;
}
async function saveDeletedIds() {
	const ids = [...deletedSet()];
	const file = deletedFile();
	await (await io()).mkdir(join(file, ".."), { recursive: true });
	await (await io()).writeFile(file, JSON.stringify(ids), "utf8");
}
function stripDeleted(hub) {
	const dead = deletedSet();
	if (!hub?.entries || dead.size === 0) return hub;
	for (const key of Object.keys(hub.entries)) {
		const id = keyOf(hub.entries[key]?.character?.tabId || key);
		if (dead.has(key) || dead.has(id)) delete hub.entries[key];
	}
	return hub;
}
function nameKeyOf(name) {
	return name.trim().toLowerCase().replace(/\s+/g, "");
}
function isNumberedTab(tabId) {
	return /-\d+$/.test(tabId.trim());
}
function pickCanonicalTabId(incoming, existing) {
	const numbered = [...new Set([incoming, ...existing].map((id) => id.trim()).filter(Boolean))].filter(isNumberedTab);
	if (isNumberedTab(incoming)) return incoming;
	if (numbered.length > 0) return numbered.sort((a, b) => b.length - a.length || a.localeCompare(b))[0];
	return existing[0] ?? incoming;
}
function cloneCharacter(character) {
	return JSON.parse(JSON.stringify(character));
}
function emptyResource(resource) {
	const current = Number(resource?.current) || 0;
	const max = Number(resource?.max) || 0;
	return current === 0 && max === 0;
}
function playPatch(prev, incoming) {
	const next = cloneCharacter(prev);
	next.morale = clampMorale(incoming.morale ?? prev.morale);
	next.moraleAxes = normalizeMoraleAxes(incoming.moraleAxes ?? prev.moraleAxes);
	// GM 標記只准 gmSetChecksFn 改（writeHubCharacter opts.gmChecks）；play/sheet 一律保留舊值。
	next.gmChecks = normalizeGmChecks(prev.gmChecks);
	next.gearUnlocked = [...new Set([...(prev.gearUnlocked ?? []), ...(incoming.gearUnlocked ?? [])])];
	next.hp = incoming.hp ?? prev.hp;
	next.energy = incoming.energy ?? prev.energy;
	next.stress = incoming.stress ?? prev.stress;
	next.stressTemp = Math.max(0, Math.round(Number(incoming.stressTemp ?? prev.stressTemp) || 0));
	next.items = incoming.items ?? prev.items;
	next.weapons = incoming.weapons ?? prev.weapons;
	next.armors = incoming.armors ?? prev.armors;
	if (incoming.sessionLogs) next.sessionLogs = incoming.sessionLogs;
	if (incoming.downtime) next.downtime = incoming.downtime;
	if (incoming.parts) next.parts = incoming.parts;
	if (incoming.gear) next.gear = incoming.gear;
	else if (prev.gear) next.gear = prev.gear;
	if (incoming.partMarks) next.partMarks = incoming.partMarks;
	if (typeof incoming.nameBlood === "boolean") next.nameBlood = incoming.nameBlood;
	if (validCitizenId(incoming.citizenId)) next.citizenId = canonicalCitizenId(incoming.citizenId);
	if (Number.isInteger(incoming.hpFigure) && incoming.hpFigure >= 0 && incoming.hpFigure <= FIGURE_MAX) next.hpFigure = incoming.hpFigure;
	if (incoming.figureFace === null) next.figureFace = void 0;
	else if (Number.isInteger(incoming.figureFace) && incoming.figureFace >= 0 && incoming.figureFace <= 9) next.figureFace = incoming.figureFace;
	if (Array.isArray(incoming.dollTalk)) next.dollTalk = cleanDollTalk(incoming.dollTalk);
	if (typeof incoming.dollDance === "string") next.dollDance = cleanDollDance(incoming.dollDance) || void 0;
	if (typeof incoming.dollLook === "string") next.dollLook = cleanDollLook(incoming.dollLook) || void 0;
	if (incoming.vitalsFormula === 3 || prev.vitalsFormula === 3) next.vitalsFormula = 3;
	else if (incoming.vitalsFormula === 2) next.vitalsFormula = 2;
	if (Number.isFinite(incoming.nativeStressMax)) next.nativeStressMax = incoming.nativeStressMax;
	if (Number.isFinite(incoming.nativeEnergyMax)) next.nativeEnergyMax = incoming.nativeEnergyMax;
	if (!emptyResource(incoming.knowledge) || emptyResource(prev.knowledge)) next.knowledge = incoming.knowledge ?? prev.knowledge;
	if (!emptyResource(incoming.leadership) || emptyResource(prev.leadership)) next.leadership = incoming.leadership ?? prev.leadership;
	if ((Number(incoming.initiative) || 0) !== 0 || (Number(prev.initiative) || 0) === 0) next.initiative = Number(incoming.initiative) || 0;
	return keepNewerLook(next, prev);
}
function lookRev(character) {
	return Number(character?.downtime?.look?.rev) || 0;
}
function keepNewerLook(base, other) {
	const newer = lookRev(other) > lookRev(base) ? other : null;
	if (!newer?.downtime?.look) return base;
	const downtime = base.downtime ?? newer.downtime;
	if (!downtime) return base;
	return {
		...base,
		downtime: {
			...downtime,
			look: newer.downtime.look
		}
	};
}
function mergeCardEntries(prev, row) {
	// Rebuilt cards are self-contained. Legacy sheet rows cannot supply their base.
	const prevDone = prev.character.coreRebuild === 1;
	const rowDone = row.character.coreRebuild === 1;
	if (prevDone || rowDone) {
		const prevRevision = prev.character.packRevision ?? 0;
		const rowRevision = row.character.packRevision ?? 0;
		const newer = rowRevision > prevRevision || (rowRevision === prevRevision && row.updatedAt >= prev.updatedAt);
		const latest = rowDone && (!prevDone || newer) ? row : prev;
		const other = latest === row ? prev : row;
		const character = cloneCharacter(latest.character);
		if (character.morale == null && other.character.morale != null) character.morale = clampMorale(other.character.morale);
		if (character.moraleAxes == null && other.character.moraleAxes != null) character.moraleAxes = normalizeMoraleAxes(other.character.moraleAxes);
		if (character.gmChecks == null && other.character.gmChecks != null) character.gmChecks = normalizeGmChecks(other.character.gmChecks);
		character.gearUnlocked = [...new Set([...(character.gearUnlocked ?? []), ...(other.character.gearUnlocked ?? [])])];
		return { ...latest, character };
	}
	const prevSheet = Number(prev.sheetAt) || (prev.source === "sheet" ? prev.updatedAt : 0);
	const nextSheet = Number(row.sheetAt) || (row.source === "sheet" ? row.updatedAt : 0);
	const sheetFirst = nextSheet >= prevSheet ? row : prev;
	const playFirst = row.updatedAt >= prev.updatedAt ? row : prev;
	const merged = keepNewerLook(keepNewerLook(Math.max(prevSheet, nextSheet) >= playFirst.updatedAt ? cloneCharacter(sheetFirst.character) : playPatch(sheetFirst.character, playFirst.character), prev.character), row.character);
	merged.gmChecks = normalizeGmChecks((row.updatedAt >= prev.updatedAt ? row : prev).character.gmChecks);
	merged.gearUnlocked = [...new Set([...(prev.character.gearUnlocked ?? []), ...(row.character.gearUnlocked ?? []), ...(merged.gearUnlocked ?? [])])];
	return {
		character: merged,
		updatedAt: Math.max(prev.updatedAt, row.updatedAt, playFirst.updatedAt),
		source: Math.max(prevSheet, nextSheet) >= playFirst.updatedAt ? sheetFirst.source : playFirst.source,
		sheetAt: Math.max(prevSheet, nextSheet)
	};
}
function entryCount(hub) {
	if (!hub?.entries) return 0;
	return Object.keys(hub.entries).length;
}
function isEntry(value) {
	if (!value || typeof value !== "object") return false;
	const row = value;
	return Boolean(row.character && typeof row.character.tabId === "string");
}
export function mergeHubStates(disk, live): HubState {
	const entries = {};
	for (const source of [disk, live]) {
		if (!source?.entries) continue;
		for (const [key, row] of Object.entries(source.entries)) {
			if (!isEntry(row)) continue;
			const id = keyOf(row.character.tabId || key);
			const prev = entries[id];
			if (!prev) {
				entries[id] = {
					character: cloneCharacter(row.character),
					updatedAt: Number(row.updatedAt) || 0,
					source: row.source === "play" ? "play" : "sheet",
					sheetAt: Number(row.sheetAt) || (row.source === "sheet" ? Number(row.updatedAt) || 0 : 0)
				};
				continue;
			}
			entries[id] = mergeCardEntries(prev, {
				character: cloneCharacter(row.character),
				updatedAt: Number(row.updatedAt) || 0,
				source: row.source === "play" ? "play" : "sheet",
				sheetAt: Number(row.sheetAt) || (row.source === "sheet" ? Number(row.updatedAt) || 0 : 0)
			});
		}
	}
	return {
		sheetOpen: live?.sheetOpen ?? disk?.sheetOpen ?? false,
		pulledAt: Math.max(Number(live?.pulledAt) || 0, Number(disk?.pulledAt) || 0),
		playAt: Math.max(Number(live?.playAt) || 0, Number(disk?.playAt) || 0),
		wipeAt: Math.max(Number(live?.wipeAt) || 0, Number(disk?.wipeAt) || 0),
		entries
	};
}
export function overlayHubStates(base, overlay): HubState {
	const filled = mergeHubStates(base, null);
	if (!overlay?.entries) return filled;
	for (const [key, row] of Object.entries(overlay.entries)) {
		if (!isEntry(row)) continue;
		const id = keyOf(row.character.tabId || key);
		filled.entries[id] = {
			character: cloneCharacter(row.character),
			updatedAt: Number(row.updatedAt) || 0,
			source: row.source === "play" ? "play" : "sheet",
			sheetAt: Number(row.sheetAt) || (row.source === "sheet" ? Number(row.updatedAt) || 0 : 0)
		};
	}
	return {
		sheetOpen: overlay.sheetOpen ?? filled.sheetOpen,
		pulledAt: Math.max(filled.pulledAt, Number(overlay.pulledAt) || 0),
		playAt: Math.max(filled.playAt, Number(overlay.playAt) || 0),
		wipeAt: Math.max(Number(filled.wipeAt) || 0, Number(overlay.wipeAt) || 0),
		entries: filled.entries
	};
}
function parseHub(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return null;
		return mergeHubStates(parsed, null);
	} catch {
		return null;
	}
}
export async function loadStoredCharactersForPreview(): Promise<Character[]> {
	const store = await readStoreHub();
	return Object.values(store.entries).map((row) => row.character);
}
export function peekHub(): HubState {
	g.__velenkaHub__ ??= emptyHub();
	return g.__velenkaHub__;
}
export function markHubImported() {
	const hub = peekHub();
	hub.wipeAt = 0;
	g.__velenkaHubWiped__ = false;
}
export async function persistImportedHub() {
	const hub = peekHub();
	if (Object.keys(hub.entries).length === 0) return;
	await (await hubDb()).persistHubToDb(hub, { prune: true });
}
export function setSheetOpen(open, now = Date.now()): HubView {
	const hub = peekHub();
	hub.sheetOpen = open;
	if (open) hub.pulledAt = now;
	persistHub();
	return snapshotHub();
}
export function readHubCharacter(id): HubEntry | undefined {
	return peekHub().entries[keyOf(id)];
}
export function findHubCharacter(id): Character | undefined {
	const raw = id.trim();
	if (!raw) return void 0;
	const direct = readHubCharacter(raw);
	if (direct) return direct.character;
	const key = raw.toLowerCase().replace(/\s+/g, "");
	const all = listHubCharacters();
	const byTab = all.find((row) => row.tabId.toLowerCase() === raw.toLowerCase());
	if (byTab) return byTab;
	const named = all.filter((row) => row.name.trim().toLowerCase() === raw.toLowerCase() || row.name.replace(/\s+/g, "").toLowerCase() === key);
	if (named.length === 1) return named[0];
	if (named.length > 1) return named.find((row) => /-\d+$/.test(row.tabId)) ?? named.sort((a, b) => b.tabId.length - a.tabId.length)[0];
}
export function writeHubCharacter(character, source, now = Date.now(), opts: { replaceCard?: boolean; replacePortrait?: boolean; keepNames?: boolean; gmChecks?: boolean } | undefined = undefined): Character {
	if (deletedSet().has(keyOf(character?.tabId || ""))) return cloneCharacter(character);
	const hub = peekHub();
	const nameKey = nameKeyOf(character.name);
	const sameName = Object.values(hub.entries).filter((row) => nameKey && nameKeyOf(row.character.name) === nameKey);
	const tabId = opts?.keepNames
		? String(character.tabId || "").trim()
		: pickCanonicalTabId(character.tabId, sameName.map((row) => row.character.tabId));
	const key = keyOf(tabId);
	const prevRow = hub.entries[key];
	const prev = prevRow?.character;
	const incomingPortrait = cloneCharacter(character).portrait;
	const incomingGmChecks = character.gmChecks;
	let copy = cloneCharacter(character);
	copy.tabId = tabId;
	copy.zoomPortrait = null;
	copy.bodyPortrait = null;
	copy.wornBody = null;
	copy.wornZoom = null;
	copy.motionPortrait = null;
	if (source === "play" && prev && !opts?.replaceCard) copy = playPatch(prev, copy);
	else if (source === "play" && prev && opts?.replaceCard) {
		if (emptyResource(copy.knowledge) && !emptyResource(prev.knowledge)) copy.knowledge = prev.knowledge;
		if (emptyResource(copy.leadership) && !emptyResource(prev.leadership)) copy.leadership = prev.leadership;
		if (!(Number(copy.initiative) || 0) && (Number(prev.initiative) || 0)) copy.initiative = prev.initiative;
		if (copy.morale == null && prev.morale != null) copy.morale = prev.morale;
		if (copy.moraleAxes == null && prev.moraleAxes != null) copy.moraleAxes = normalizeMoraleAxes(prev.moraleAxes);
		if (copy.gmChecks == null && prev.gmChecks != null) copy.gmChecks = normalizeGmChecks(prev.gmChecks);
	}
	copy.hp = {
		current: Math.max(0, Number(copy.hp?.current) || 0),
		max: Math.max(0, Number(copy.hp?.max) || 0),
		label: copy.hp?.label || "生命"
	};
	copy.energy = {
		current: Math.max(0, Number(copy.energy?.current) || 0),
		max: Math.max(0, Number(copy.energy?.max) || 0),
		label: copy.energy?.label || "能量"
	};
	copy.stress = {
		current: Math.max(0, Number(copy.stress?.current) || 0),
		max: Math.max(0, Number(copy.stress?.max) || 0),
		label: copy.stress?.label || "壓力"
	};
	copy.leadership = {
		current: Math.max(0, Number(copy.leadership?.current) || 0),
		max: Math.max(0, Number(copy.leadership?.max) || 0),
		label: copy.leadership?.label || "領導"
	};
	copy.knowledge = {
		current: Math.max(0, Number(copy.knowledge?.current) || 0),
		max: Math.max(0, Number(copy.knowledge?.max) || 0),
		label: copy.knowledge?.label || "知識點"
	};
	copy.morale = clampMorale(copy.morale ?? prev?.morale);
	copy.moraleAxes = normalizeMoraleAxes(copy.moraleAxes ?? prev?.moraleAxes);
	copy.gearUnlocked = [...new Set([...(prev?.gearUnlocked ?? []), ...(copy.gearUnlocked ?? [])])];
	copy.gmChecks = opts?.gmChecks ? normalizeGmChecks(incomingGmChecks) : normalizeGmChecks(prev?.gmChecks);
	copy.initiative = Math.max(0, Number(copy.initiative) || 0);
	copy.hp.current = Math.min(copy.hp.max, copy.hp.current);
	copy.energy.current = Math.min(copy.energy.max, copy.energy.current);
	copy.stress.current = Math.min(copy.stress.max, copy.stress.current);
	copy.leadership.current = Math.min(copy.leadership.max, copy.leadership.current);
	copy.knowledge.current = Math.min(copy.knowledge.max, copy.knowledge.current);
	if (source === "sheet") {
		if (prev?.coreRebuild === 1) {
			copy = cloneCharacter(prev);
		} else if (prev) {
			copy.hp = prev.hp;
			copy.energy = prev.energy;
			copy.stress = prev.stress;
			copy.morale = clampMorale(prev.morale);
			copy.moraleAxes = normalizeMoraleAxes(prev.moraleAxes);
			copy.gmChecks = normalizeGmChecks(prev.gmChecks);
			copy.nativeStressMax = prev.nativeStressMax;
			copy.nativeEnergyMax = prev.nativeEnergyMax;
			copy.vitalsFormula = prev.vitalsFormula;
			copy.parts = prev.parts;
			if (prev.gear) copy.gear = prev.gear;
			if (prev.vitalsFormula === 3) copy.downed = Boolean(prev.downed);
			if (prev.vitalsFormula === 3 && Array.isArray(prev.attributes) && Array.isArray(copy.attributes)) {
				copy.attributes = copy.attributes.map((row) => {
					const key = String(row.skillName || row.name || "");
					const prevRow = prev.attributes.find((item) => String(item.skillName || item.name || "") === key);
					if (!prevRow || !Number.isFinite(Number(prevRow.value))) return row;
					return { ...row, value: prevRow.value };
				});
			}
			copy.partMarks = prev.partMarks;
			copy.hpFigure = prev.hpFigure;
			copy.figureFace = prev.figureFace;
			copy.dollTalk = prev.dollTalk;
			copy.dollDance = prev.dollDance;
			copy.dollLook = prev.dollLook;
			copy.nameBlood = Boolean(prev.nameBlood);
			if (validCitizenId(prev.citizenId)) copy.citizenId = canonicalCitizenId(prev.citizenId);
			else if (!validCitizenId(copy.citizenId)) copy.citizenId = makeCitizenId(copy.origin || "", copy.tabId || "x");
			if (prev.downtime) copy.downtime = prev.downtime;
		} else {
			const sealed = applyFormulaVitals(copy);
			copy.hp = sealed.hp;
			copy.energy = sealed.energy;
			copy.stress = sealed.stress;
			copy.nativeStressMax = sealed.nativeStressMax;
			copy.nativeEnergyMax = sealed.nativeEnergyMax;
			copy.vitalsFormula = 2;
			if (!validCitizenId(copy.citizenId)) copy.citizenId = makeCitizenId(copy.origin || "", copy.tabId || "x");
		}
	} else {
		if (prev && Number.isFinite(prev.nativeStressMax) && !Number.isFinite(copy.nativeStressMax)) copy.nativeStressMax = prev.nativeStressMax;
		if (prev && Number.isFinite(prev.nativeEnergyMax) && !Number.isFinite(copy.nativeEnergyMax)) copy.nativeEnergyMax = prev.nativeEnergyMax;
		if (copy.vitalsFormula === 3 || prev?.vitalsFormula === 3) copy.vitalsFormula = 3;
		else if (prev?.vitalsFormula === 2) copy.vitalsFormula = 2;
		if (!copy.parts && prev?.parts) copy.parts = prev.parts;
		if (!copy.gear && prev?.gear) copy.gear = prev.gear;
	}
	if ((prev?.packRevision ?? 0) > (copy.packRevision ?? 0)) {
		copy.packRevision = prev.packRevision;
		copy.gear = { ...(copy.gear ?? prev.gear), pack: prev.gear.pack, storage: prev.gear.storage ?? [] };
		copy.downtime = {
			...(copy.downtime ?? prev.downtime),
			cash: prev.downtime.cash,
			cashInitialized: true
		};
	}
	if (prev?.coreRebuild === 1) {
		copy.coreRebuild = 1;
		if (!copy.coreRebuildAt) copy.coreRebuildAt = prev.coreRebuildAt;
	}
	if (opts?.replacePortrait && incomingPortrait) copy.portrait = incomingPortrait;
	else copy.portrait = prev?.portrait || copy.portrait || null;
	if (!copy.portrait) copy.portrait = prev?.portrait ?? null;
	if (source === "sheet" && prev?.sessionLogs?.length && !(copy.sessionLogs && copy.sessionLogs.length)) copy.sessionLogs = prev.sessionLogs;
	copy.sessionLogs = copy.sessionLogs ?? prev?.sessionLogs ?? [];
	if (source === "sheet" && prev?.downtime && !copy.downtime) copy.downtime = prev.downtime;
	copy.downtime = copy.downtime ?? prev?.downtime;
	if (source === "play" && prev) copy = keepNewerLook(copy, prev);
	copy.relationships = realRelationships(copy.relationships);
	copy.citizenId = canonicalCitizenId(copy.citizenId) || makeCitizenId(copy.origin || "", copy.tabId || "x");
	const sheetAt = source === "sheet" && !opts?.replacePortrait ? now : Number(prevRow?.sheetAt) || (prevRow?.source === "sheet" ? Number(prevRow.updatedAt) || 0 : 0);
	const row = {
		character: copy,
		updatedAt: now,
		source,
		sheetAt
	};
	hub.entries[key] = row;
	if (source === "play") hub.playAt = now;
	if (source === "sheet" && !opts?.replacePortrait) hub.pulledAt = now;
	if (!opts?.keepNames) dropDuplicateNames(nameKey, key);
	persistOneCard(key, row);
	return copy;
}
export function rememberCitizen(tabId, citizenId) {
	const next = canonicalCitizenId(citizenId);
	if (!next) return;
	const key = keyOf(tabId);
	const row = peekHub().entries[key];
	if (!row) return;
	const prev = canonicalCitizenId(row.character.citizenId);
	if (prev && prev !== next) return;
	if (row.character.citizenId === next) return;
	row.character = {
		...row.character,
		citizenId: next
	};
	persistOneCard(key, row);
}
/** Fill missing sheet skills without bumping the play clock. */
export function patchHubAttributes(tabId, attributes) {
	const key = keyOf(tabId);
	const row = peekHub().entries[key];
	if (!row || !attributes?.length || row.character.coreRebuild === 1) return;
	row.character = {
		...row.character,
		attributes
	};
	persistOneCard(key, row);
}
/** Remember the sheet's own maxima without touching the live session bars. */
export function keepNativeMaxes(tabId, stressMax, energyMax) {
	const key = keyOf(tabId);
	const row = peekHub().entries[key];
	if (!row || row.character.coreRebuild === 1) return;
	const stress = Math.max(0, Math.round(Number(stressMax) || 0));
	const energy = Math.max(0, Math.round(Number(energyMax) || 0));
	if (stress <= 0 && energy <= 0) return;
	if (row.character.nativeStressMax === stress && row.character.nativeEnergyMax === energy) return;
	row.character = {
		...row.character,
		nativeStressMax: stress,
		nativeEnergyMax: energy
	};
	persistOneCard(key, row);
}
function dropDuplicateNames(nameKey, keepKey) {
	if (!nameKey) return;
	const hub = peekHub();
	for (const [id, row] of Object.entries(hub.entries)) {
		if (id === keepKey) continue;
		if (nameKeyOf(row.character.name) !== nameKey) continue;
		delete hub.entries[id];
		io().then((fs) => fs.unlink(join(hubPaths().cardDir, cardFileName(id)))).catch(() => void 0);
		io().then((fs) => fs.unlink(join(SEED_DIR, cardFileName(id)))).catch(() => void 0);
	}
}
export function listHubCharacters(): Character[] {
	const dead = deletedSet();
	return Object.values(peekHub().entries).map((row) => cloneCharacter(row.character)).filter((row) => !dead.has(keyOf(row.tabId)));
}
export function snapshotHub(): HubView {
	const hub = peekHub();
	const dead = deletedSet();
	const cards = Object.values(hub.entries).filter((row) => !dead.has(keyOf(row.character.tabId))).map((row) => ({
		tabId: row.character.tabId,
		name: row.character.name,
		occupation: row.character.occupation,
		portrait: row.character.portrait,
		hp: row.character.hp,
		energy: row.character.energy,
		stress: row.character.stress,
		leadership: row.character.leadership ?? { current: 0, max: 0, label: "領導" },
		morale: clampMorale(row.character.morale),
		moraleAxes: normalizeMoraleAxes(row.character.moraleAxes),
		gmChecks: normalizeGmChecks(row.character.gmChecks),
		personality: [...new Set([...(row.character.personality ?? []), ...(row.character.traits ?? [])].map((v) => String(v ?? "").trim()).filter(Boolean))].slice(0, 6),
		origin: String(row.character.origin ?? "").trim(),
		inventory: {
			items: (row.character.items ?? []).map((v) => String(v ?? "").trim()).filter(Boolean),
			weapons: (row.character.weapons ?? []).filter((w) => w?.name?.trim()).map((w) => ({
				name: w.name.trim(),
				detail: [w.damage ? `傷害 ${w.damage}` : "", w.range ? `距離 ${w.range}` : ""].filter(Boolean).join(" · ")
			})),
			armors: (row.character.armors ?? []).filter((a) => a?.name?.trim()).map((a) => ({
				name: a.name.trim(),
				detail: a.armor ? `護甲 ${a.armor}` : ""
			}))
		},
		source: row.source,
		updatedAt: row.updatedAt,
		storyUnlocked: Boolean(row.character.downtime?.storyUnlocked)
	})).sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
	return {
		sheetOpen: hub.sheetOpen,
		pulledAt: hub.pulledAt,
		playAt: hub.playAt,
		count: cards.length,
		cards
	};
}
var persistChain = Promise.resolve();
function hubDb() {
	return import("./hub-db.ts");
}
function persistHub() {
	if (g.__velenkaHubSkipPersist__) return persistChain;
	persistChain = persistChain.then(writeHubFile, writeHubFile);
	return persistChain;
}
export async function flushHub() {
	if (g.__velenkaHubSkipPersist__) return;
	persistChain = persistChain.then(writeHubFile, writeHubFile);
	await persistChain;
}
function persistOneCard(key, row) {
	if (g.__velenkaHubSkipPersist__) return persistChain;
	persistChain = persistChain.then(() => writeCardAndIndex(key, row), () => writeCardAndIndex(key, row));
	return persistChain;
}
function cardFileName(key) {
	return `${key.replace(/[^a-z0-9._-]+/gi, "_")}.json`;
}
async function loadCardsFrom(dir) {
	const entries = {};
	try {
		const names = await (await io()).readdir(dir);
		await Promise.all(names.filter((name) => name.endsWith(".json") && !name.endsWith(".tmp")).map(async (name) => {
			try {
				const raw = await (await io()).readFile(join(dir, name), "utf8");
				const row = JSON.parse(raw);
				if (!isEntry(row)) return;
				const id = keyOf(row.character.tabId || name.replace(/\.json$/, ""));
				if (dir === SEED_DIR && ALIAS_TAB_IDS.has(id)) return;
				entries[id] = {
					character: cloneCharacter(row.character),
					updatedAt: dir === SEED_DIR ? 0 : Number(row.updatedAt) || 0,
					source: dir === SEED_DIR ? "sheet" : row.source === "play" ? "play" : "sheet",
					sheetAt: dir === SEED_DIR ? 0 : Number(row.sheetAt) || 0
				};
			} catch {}
		}));
	} catch {}
	return entries;
}
async function loadAllCards() {
	return loadCardsFrom(hubPaths().cardDir);
}
async function readIndexFile() {
	try {
		const raw = await (await io()).readFile(hubPaths().indexFile, "utf8");
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return null;
		return parsed;
	} catch {
		return null;
	}
}
function epochOf(row) {
	return Math.max(Number(row?.wipeAt) || 0, Number(row?.pulledAt) || 0);
}
async function diskIsNewerThan(live) {
	const idx = await readIndexFile();
	if (!idx) return false;
	return epochOf(idx) > epochOf(live);
}
async function writeCardFile(key, row) {
	const idx = await readIndexFile();
	const rowAt = Math.max(Number(row.sheetAt) || 0, Number(row.updatedAt) || 0);
	const wipeAt = Number(idx?.wipeAt) || 0;
	const pulledAt = Number(idx?.pulledAt) || 0;
	if (idx && wipeAt > rowAt && wipeAt > pulledAt) return;
	const json = JSON.stringify(row);
	const name = cardFileName(key);
	const dir = hubPaths().cardDir;
	await (await io()).mkdir(dir, { recursive: true });
	const dest = join(dir, name);
	try {
		const existing = JSON.parse(await (await io()).readFile(dest, "utf8"));
		if ((Number(existing.updatedAt) || 0) > (Number(row.updatedAt) || 0)) return;
	} catch {}
	const tmp = `${dest}.tmp`;
	await (await io()).writeFile(tmp, json, "utf8");
	await (await io()).rename(tmp, dest);
}
async function writeCardAndIndex(key, row) {
	await ensureHubLoaded();
	const live = peekHub();
	const current = live.entries[key];
	const rowAt = Number(row.updatedAt) || 0;
	const curAt = Number(current?.updatedAt) || 0;
	const revisionDiff = (current?.character.packRevision ?? 0) - (row.character.packRevision ?? 0);
	const saving = current && (revisionDiff > 0 || (revisionDiff === 0 && curAt > rowAt)) ? current : row;
	live.entries[key] = saving;
	const wipeAt = Number(live.wipeAt) || 0;
	if (wipeAt > Math.max(Number(saving.updatedAt) || 0, Number(saving.sheetAt) || 0) && wipeAt > (Number(live.pulledAt) || 0)) return;
	await writeCardFile(key, saving);
	await writeIndexFile();
	const db = await hubDb();
	await db.upsertHubCard(key, saving);
	await db.saveHubMeta(live);
}
async function writeIndexFile() {
	const hub = peekHub();
	const { indexFile } = hubPaths();
	await (await io()).mkdir(join(indexFile, ".."), { recursive: true });
	await (await io()).writeFile(indexFile, JSON.stringify({
		sheetOpen: hub.sheetOpen,
		pulledAt: hub.pulledAt,
		playAt: hub.playAt,
		wipeAt: hub.wipeAt || 0,
		ids: Object.keys(hub.entries)
	}), "utf8");
}
async function readAggregateHub() {
	const { hubFile, hubBak } = hubPaths();
	for (const file of [hubFile, hubBak]) try {
		const parsed = parseHub(await (await io()).readFile(file, "utf8"));
		if (parsed && entryCount(parsed) > 0) return parsed;
	} catch {}
	return null;
}
async function readStoreHub() {
	const db = await (await hubDb()).loadHubFromDb();
	const local = await readDiskHub() ?? emptyHub();
	let store = seedHubState();
	if (entryCount(local) > 0) store = mergeHubStates(store, local);
	if (db && entryCount(db) > 0) store = mergeHubStates(store, db);
	if (entryCount(store) > 0) return stripDeleted(store);
	if (db && (Number(db.wipeAt) || 0) > (Number(db.pulledAt) || 0)) return db;
	return stripDeleted(store);
}
async function readDiskHub() {
	const index = await readIndexFile();
	const cards = await loadAllCards();
	const cardCount = Object.keys(cards).length;
	const wipeAt = Number(index?.wipeAt) || 0;
	const pulledAt = Number(index?.pulledAt) || 0;
	if (cardCount > 0) return {
		sheetOpen: Boolean(index?.sheetOpen),
		pulledAt,
		playAt: Number(index?.playAt) || 0,
		wipeAt,
		entries: cards
	};
	if (wipeAt > pulledAt) return {
		sheetOpen: false,
		pulledAt: 0,
		playAt: 0,
		wipeAt,
		entries: {}
	};
	const aggregate = await readAggregateHub();
	if (aggregate && entryCount(aggregate) > 0) return {
		...aggregate,
		wipeAt: Number(aggregate.wipeAt) || wipeAt
	};
	if (wipeAt > 0) return {
		...emptyHub(),
		wipeAt
	};
	return emptyHub();
}
async function syncHubFromDisk() {
	if (g.__velenkaHubSkipPersist__) return;
	const live = peekHub();
	const store = await readStoreHub();
	if (entryCount(store) === 0) {
		if ((store.wipeAt || 0) > (live.pulledAt || 0) && (store.wipeAt || 0) > 0) {
			g.__velenkaHub__ = {
				sheetOpen: live.sheetOpen,
				pulledAt: 0,
				playAt: 0,
				wipeAt: store.wipeAt,
				entries: {}
			};
			g.__velenkaHubWiped__ = true;
		}
		return;
	}
	const merged = mergeHubStates(store, live);
	g.__velenkaHub__ = {
		sheetOpen: live.sheetOpen,
		pulledAt: Math.max(live.pulledAt || 0, store.pulledAt || 0),
		playAt: Math.max(live.playAt || 0, store.playAt || 0),
		wipeAt: Math.max(live.wipeAt || 0, store.wipeAt || 0),
		entries: merged.entries
	};
	stripDeleted(g.__velenkaHub__);
	g.__velenkaHubWiped__ = false;
}
async function migrateCards(entries) {
	await (await io()).mkdir(hubPaths().cardDir, { recursive: true });
	for (const [key, row] of Object.entries(entries)) try {
		await writeCardFile(key, row);
	} catch {}
}
var vitalsLocking = false;
async function lockFormulaVitals() {
	if (vitalsLocking) return;
	const hub = peekHub();
	const pending = Object.values(hub.entries).filter((row) => {
		const rule = row.character.vitalsFormula;
		return !needsCoreRebuild(row.character) && rule !== 2 && rule !== 3;
	});
	if (pending.length === 0) return;
	vitalsLocking = true;
	try {
		const { loadPlaySnapshots, applyPlaySnapshot, savePlaySnapshot } = await import("./play-db.ts");
		let snaps = /* @__PURE__ */ new Map();
		try {
			snaps = await loadPlaySnapshots(pending.map((row) => row.character.tabId));
		} catch {
			snaps = /* @__PURE__ */ new Map();
		}
		const at = Date.now();
		for (const row of pending) {
			const key = row.character.tabId.trim().toLowerCase();
			const snap = snaps.get(key);
			const sheetAt = Number(row.sheetAt) || 0;
			let live = cloneCharacter(row.character);
			if (snap && !(sheetAt && snap.updatedAt < sheetAt)) live = applyPlaySnapshot(live, snap);
			const next = applyFormulaVitals(live);
			writeHubCharacter(next, "play", at, { replaceCard: true });
			try {
				await savePlaySnapshot(next, at);
			} catch {}
		}
	} finally {
		vitalsLocking = false;
	}
}
async function writeHubFile() {
	try {
		await ensureHubLoaded();
		const live = peekHub();
		stripDeleted(live);
		if (entryCount(live) === 0) return;
		if (await diskIsNewerThan(live)) return;
		await migrateCards(live.entries);
		await writeIndexFile();
		await (await hubDb()).persistHubToDb(live);
		const json = JSON.stringify(live);
		const { hubFile, hubTmp, hubBak } = hubPaths();
		await (await io()).mkdir(join(hubFile, ".."), { recursive: true });
		await (await io()).writeFile(hubTmp, json, "utf8");
		await (await io()).rename(hubTmp, hubFile);
		await (await io()).writeFile(hubBak, json, "utf8");
	} catch {}
}
function stampCitizenIds() {
	const hub = peekHub();
	for (const row of Object.values(hub.entries)) {
		if (needsCoreRebuild(row.character)) continue;
		const current = row.character.citizenId || "";
		const next = canonicalCitizenId(current) || makeCitizenId(row.character.origin || "", row.character.tabId || "x");
		if (!next || current === next) continue;
		row.character = {
			...row.character,
			citizenId: next
		};
		persistOneCard(keyOf(row.character.tabId), row);
	}
}
const ROSTER_REFILL = "2026-12-29-full";
var refillOnce = null;
async function refillRosterOnce() {
	if (refillOnce) return refillOnce;
	refillOnce = (async () => {
		const { getSql } = await import("../db.ts");
		let sql;
		try {
			sql = await getSql();
		} catch {
			return;
		}
		await sql.query(`create table if not exists app_flags (key text primary key, value text)`);
		const found = await sql.query(`select value from app_flags where key = $1`, ["roster_refill"]);
		if (found[0] && found[0].value === ROSTER_REFILL) return;
		const { savePlaySnapshot } = await import("./play-db.ts");
		const { emptyLoadout } = await import("./gear.ts");
		const { emptyStressBreaks } = await import("./stress-break.ts");
		const { baseAttributeValue, baseBodyValue, partMaxFromBody, totalHpFromBody } = await import("./hp-rules.ts");
		const at = Date.now();
		for (const row of Object.values(peekHub().entries)) {
			const character = row.character;
			if (!character || needsCoreRebuild(character)) continue;
			const body = baseBodyValue(character);
			const sense = (character.attributes ?? []).find((item) => item.skillName?.trim() === "感知" || item.name?.trim() === "感知");
			const spirit = (character.attributes ?? []).find((item) => item.skillName?.trim() === "精神" || item.name?.trim() === "精神");
			const energyMax = 3 + baseAttributeValue(sense);
			const stressMax = Math.min(5, Math.max(0, 2 + baseAttributeValue(spirit)));
			const totalHp = totalHpFromBody(body);
			const next = {
				...character,
				hp: { label: "生命", current: totalHp, max: totalHp },
				energy: { label: "能量", current: energyMax, max: energyMax },
				stress: { label: "壓力", current: 0, max: stressMax },
				parts: partMaxFromBody(body),
				items: [],
				weapons: [],
				armors: [],
				gear: emptyLoadout(),
				armor: 0,
				stressBreaks: emptyStressBreaks(),
				stressTemp: 0,
				nativeStressMax: stressMax
			};
			writeHubCharacter(next, "play", at, { replaceCard: true });
			try {
				await savePlaySnapshot(next, at);
			} catch {}
		}
		await sql.query(
			`insert into app_flags (key, value) values ('roster_refill', $1)
			 on conflict (key) do update set value = excluded.value`,
			[ROSTER_REFILL]
		);
	})().catch(() => undefined);
	return refillOnce;
}
export async function ensureHubLoaded() {
	await loadDeletedIds();
	if (g.__velenkaHubLoaded__ && g.__velenkaHub__) {
		await syncHubFromDisk();
		stripDeleted(peekHub());
		if (!vitalsLocking) await lockFormulaVitals();
		stampCitizenIds();
		await refillRosterOnce();
		return peekHub();
	}
	g.__velenkaHubLoading__ ??= (async () => {
		const store = await readStoreHub();
		const live = g.__velenkaHub__;
		const merged = live && entryCount(live) > 0 && epochOf(live) >= epochOf(store) ? overlayHubStates(store, live) : overlayHubStates(live, store);
		g.__velenkaHub__ = merged;
		g.__velenkaHubWiped__ = entryCount(merged) === 0 && (merged.wipeAt || 0) > (merged.pulledAt || 0);
		await dedupeHubCharacters();
		g.__velenkaHubLoaded__ = true;
		stripDeleted(g.__velenkaHub__);
		await lockFormulaVitals();
		stampCitizenIds();
		await refillRosterOnce();
		if (entryCount(merged) > 0 && !g.__velenkaHubSkipPersist__) (await hubDb()).persistHubToDb(merged);
		return g.__velenkaHub__;
	})();
	return g.__velenkaHubLoading__;
}
export async function removeHubCharacter(id, forever = false) {
	const key = keyOf(id);
	if (forever) deletedSet().add(key);
	const hub = peekHub();
	delete hub.entries[key];
	if (forever) stripDeleted(hub);
	if (forever) {
		try {
			await (await hubDb()).tombstoneHubCard(key);
		} catch {}
	} else {
		try {
			await (await hubDb()).deleteHubCard(key);
		} catch {}
	}
	try {
		await (await io()).unlink(join(hubPaths().cardDir, cardFileName(key)));
	} catch {}
	try {
		await (await io()).unlink(join(SEED_DIR, cardFileName(key)));
	} catch {}
	if (forever) {
		try {
			await saveDeletedIds();
		} catch {}
	}
	try {
		await writeIndexFile();
	} catch {}
}
export async function wipeHubLibrary() {
	const wipeAt = Date.now();
	g.__velenkaHubWiped__ = true;
	g.__velenkaHub__ = {
		...emptyHub(),
		wipeAt
	};
	g.__velenkaHubLoaded__ = true;
	g.__velenkaHubLoading__ = Promise.resolve(g.__velenkaHub__);
	persistChain = persistChain.then(writeEmptyHub, writeEmptyHub);
	await persistChain;
}
async function writeEmptyHub() {
	const live = peekHub();
	if (entryCount(live) > 0) return;
	if (!live.wipeAt) return;
	const idx = await readIndexFile();
	if (idx && Number(idx.pulledAt) >= Number(live.wipeAt)) return;
	const diskCards = await loadAllCards();
	const newestDisk = Object.values(diskCards).reduce((max, row) => {
		return Math.max(max, Number(row.sheetAt) || 0, Number(row.updatedAt) || 0);
	}, Number(idx?.pulledAt) || 0);
	if (Object.keys(diskCards).length > 0 && newestDisk >= Number(live.wipeAt)) return;
	const dbMod = await hubDb();
	const db = await dbMod.loadHubFromDb();
	if (db && entryCount(db) > 0 && (Number(db.pulledAt) || 0) >= Number(live.wipeAt)) return;
	await dbMod.wipeHubDb(live.wipeAt);
	const { cardDir, hubFile, hubBak, hubTmp, indexFile } = hubPaths();
	try {
		const names = await (await io()).readdir(cardDir);
		await Promise.all(names.map(async (name) => {
			try {
				await (await io()).unlink(join(cardDir, name));
			} catch {}
		}));
	} catch {}
	await Promise.all([
		hubFile,
		hubBak,
		hubTmp,
		indexFile
	].map(async (file) => {
		try {
			await (await io()).unlink(file);
		} catch {}
	}));
	try {
		await (await io()).mkdir(cardDir, { recursive: true });
		const wipeAt = peekHub().wipeAt || Date.now();
		const payload = {
			...emptyHub(),
			wipeAt
		};
		await (await io()).writeFile(indexFile, JSON.stringify({
			sheetOpen: false,
			pulledAt: 0,
			playAt: 0,
			wipeAt,
			ids: []
		}));
		await (await io()).writeFile(hubFile, JSON.stringify(payload));
		await (await io()).writeFile(hubBak, JSON.stringify(payload));
	} catch {}
}
export async function sweepOrphanCardFiles() {
	const keep = new Set(Object.keys(peekHub().entries));
	const dir = hubPaths().cardDir;
	try {
		const names = await (await io()).readdir(dir);
		await Promise.all(names.map(async (name) => {
			if (!name.endsWith(".json") || name.endsWith(".tmp")) return;
			const key = name.replace(/\.json$/i, "");
			if (keep.has(key) || keep.has(key.toLowerCase())) return;
			try {
				await (await io()).unlink(join(dir, name));
			} catch {}
		}));
	} catch {}
}
export async function pruneAliasCards(canonicalIds) {
	const keep = new Set(canonicalIds.map(keyOf));
	const names = /* @__PURE__ */ new Map();
	for (const id of canonicalIds) {
		const name = nameKeyOf(readHubCharacter(id)?.character.name ?? "");
		if (name) names.set(name, keyOf(id));
	}
	const hub = peekHub();
	const drop = [];
	for (const [key, row] of Object.entries(hub.entries)) {
		if (keep.has(key)) continue;
		const name = nameKeyOf(row.character.name);
		if (name && names.get(name) && names.get(name) !== key) drop.push(key);
	}
	await dedupeHubCharacters();
	for (const key of drop) if (peekHub().entries[key]) await removeHubCharacter(key);
	if (drop.length > 0) await writeIndexFile();
	return drop;
}
async function dedupeHubCharacters() {
	const hub = peekHub();
	const groups = /* @__PURE__ */ new Map();
	for (const [key, row] of Object.entries(hub.entries)) {
		const name = nameKeyOf(row.character.name);
		if (!name) continue;
		const list = groups.get(name) ?? [];
		list.push(key);
		groups.set(name, list);
	}
	const drop = [];
	for (const keys of groups.values()) {
		if (keys.length < 2) continue;
		const rows = keys.map((key) => hub.entries[key]).filter((row) => Boolean(row));
		const keepKey = keyOf(pickCanonicalTabId(rows[0].character.tabId, rows.map((row) => row.character.tabId)));
		for (const key of keys) if (key !== keepKey) drop.push(key);
	}
	for (const key of drop) await removeHubCharacter(key);
	if (drop.length > 0) await writeIndexFile();
	return drop;
}
export async function loadHubSnapshot() {
	await ensureHubLoaded();
	return snapshotHub();
}

export function resetHub(patch: Partial<HubState> | undefined = undefined) {
  const next = emptyHub();
  if (patch && typeof patch === "object") {
    if (typeof patch.sheetOpen === "boolean") next.sheetOpen = patch.sheetOpen;
    if (Number.isFinite(patch.pulledAt)) next.pulledAt = patch.pulledAt;
    if (Number.isFinite(patch.playAt)) next.playAt = patch.playAt;
    if (Number.isFinite(patch.wipeAt)) next.wipeAt = patch.wipeAt;
    if (patch.entries && typeof patch.entries === "object") next.entries = patch.entries;
  }
  g.__velenkaHub__ = next;
  g.__velenkaHubLoaded__ = true;
  g.__velenkaHubLoading__ = Promise.resolve(next);
  g.__velenkaHubWiped__ = false;
  g.__velenkaHubSkipPersist__ = true;
}

export function isSheetOpen() {
  return Boolean(peekHub().sheetOpen);
}

export function shouldPullSheet(_id = "", _now = 0) {
  return false;
}
