import type { Character, StressBreak, StressBreakKind, StressBreakState } from "./types.ts";

export type StressBreakScene = "combat" | "calm";
export type BreakStatusKey = "blur" | "patience" | "shake" | "mind" | "flee" | "weak" | "burst";

export const COMBAT_BREAK_KINDS: StressBreakKind[] = [
  "hp", "energy", "drop-weapon", "drop-item", "shake", "snap", "mind", "flee", "weak", "restore", "burst",
];
export const CALM_BREAK_KINDS: StressBreakKind[] = [
  "hp", "energy", "drop-item", "blur", "patience", "snap", "mind", "scold", "weak", "restore",
];

export type BreakGuide = { kind: StressBreakKind; title: string; detail: string };

export const COMBAT_BREAK_GUIDE: BreakGuide[] = [
  { kind: "hp", title: "失血", detail: "固定 −1 生命。" },
  { kind: "energy", title: "虛脫", detail: "固定 −1 能量。" },
  { kind: "drop-weapon", title: "武器脫手", detail: "隨機一把武器掉在地上，需花動作拾取。沒有可掉的武器時改為失血。學生證和拳腳不會掉。" },
  { kind: "drop-item", title: "道具掉落", detail: "隨機一件道具掉落或損壞，之後可以找回。沒有可掉的道具時改為虛脫。" },
  { kind: "shake", title: "手抖", detail: "近戰、射擊、制服、擒抱相關檢定 −2，維持到這場結束。" },
  { kind: "snap", title: "發隊友脾氣", detail: "全部隊友進行壓力檢定；失敗者壓力 +1。" },
  { kind: "mind", title: "心緒不靈", detail: "直覺、預感、專注，以及危機感知（危險/預感）相關檢定 −2，維持到這場結束。" },
  { kind: "flee", title: "強制逃離", detail: "立刻離開戰鬥。本回合不能再攻擊，必須撤離。" },
  { kind: "weak", title: "虛弱", detail: "恐嚇、脅逼、運動、領導相關檢定 −2。不會因休息解除。" },
  { kind: "restore", title: "回氣", detail: "回復 1 點能量。" },
  { kind: "burst", title: "爆發", detail: "下一個非社交檢定獲得優勢。" },
];

export const CALM_BREAK_GUIDE: BreakGuide[] = [
  { kind: "hp", title: "失血", detail: "固定 −1 生命。" },
  { kind: "energy", title: "虛脫", detail: "固定 −1 能量。" },
  { kind: "drop-item", title: "道具掉落", detail: "隨機一件道具掉落或損壞，之後可以找回。沒有可掉的道具時改為虛脫。" },
  { kind: "blur", title: "視覺模糊", detail: "觀察、搜查、痕跡相關檢定 −2，維持到這場結束。" },
  { kind: "patience", title: "失去耐心", detail: "道理、談判、交涉、騙術相關檢定 −2，維持到這場結束。" },
  { kind: "snap", title: "發隊友脾氣", detail: "全部隊友進行壓力檢定；失敗者壓力 +1。" },
  { kind: "mind", title: "心緒不靈", detail: "直覺、預感、專注，以及危機感知（危險/預感）相關檢定 −2，維持到這場結束。" },
  { kind: "scold", title: "罵單人", detail: "選一個人進行壓力檢定；失敗者壓力 +1。" },
  { kind: "weak", title: "虛弱", detail: "恐嚇、脅逼、運動、領導相關檢定 −2。不會因休息解除。" },
  { kind: "restore", title: "回氣", detail: "回復 1 點能量。" },
];

function breakSkillName(skill: string) {
  const text = skill.replace(/[／]/g, "/").replace(/\s+/g, "");
  if (
    text === "危機感知" ||
    text === "危險感知" ||
    text === "危險/感知" ||
    text === "危機/預感" ||
    text === "危機/感知"
  ) {
    return "危險/預感";
  }
  return skill;
}

export type StressTuneRow = { title: string; detail: string; penalty: number };
export type StressTune = Record<"blur" | "patience" | "shake" | "mind" | "weak" | "flee" | "burst", StressTuneRow>;

export function defaultStressTune(): StressTune {
  return {
    blur: { title: "視覺模糊", detail: "觀察、搜查、痕跡", penalty: -2 },
    patience: { title: "失去耐心", detail: "道理、談判、騙術", penalty: -2 },
    shake: { title: "手抖", detail: "近戰、射擊、制服", penalty: -2 },
    mind: { title: "心緒不靈", detail: "直覺、預感、專注", penalty: -2 },
    weak: { title: "虛弱", detail: "恐嚇、運動、領導", penalty: -2 },
    flee: { title: "強制逃離", detail: "必須立刻離開戰鬥", penalty: 0 },
    burst: { title: "爆發", detail: "下一個非社交檢定有優勢", penalty: 0 },
  };
}

function stressNum(value: unknown, fallback: number) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(-8, Math.min(0, n)) : fallback;
}

export function normalizeStressTune(raw: unknown): StressTune {
  const base = defaultStressTune();
  const row = (raw ?? {}) as Partial<Record<keyof StressTune, Partial<StressTuneRow>>>;
  const next = defaultStressTune();
  (Object.keys(base) as (keyof StressTune)[]).forEach((key) => {
    const item = row[key] ?? {};
    next[key] = {
      title: String(item.title ?? base[key].title).trim().slice(0, 16) || base[key].title,
      detail: String(item.detail ?? base[key].detail).trim().slice(0, 80) || base[key].detail,
      penalty: stressNum(item.penalty, base[key].penalty),
    };
  });
  return next;
}

let stressTune = defaultStressTune();
export function setStressTune(raw: unknown) {
  stressTune = normalizeStressTune(raw);
}

const SKILL_TAGS = {
	blur: [
		"觀察",
		"搜查",
		"痕跡"
	],
	patience: [
		"道理",
		"談判",
		"交涉",
		"騙術"
	],
	shake: [
		"近戰",
		"射擊",
		"制服",
		"擒抱"
	],
	mind: [
		"直覺",
		"預感",
		"專注"
	],
	weak: [
		"恐嚇",
		"脅逼",
		"運動",
		"領導"
	]
};
const SOCIAL_TAGS = [
	"社交",
	"取悅",
	"信任",
	"騙術",
	"表演",
	"引導",
	"交涉",
	"打動",
	"談判"
];
const KEPT_GEAR = /學生證|拳[脚腳]/;
export function emptyStressBreaks(): StressBreakState {
	return {
		log: [],
		drops: [],
		blur: 0,
		patience: 0,
		shake: 0,
		mind: 0,
		flee: 0,
		weak: 0,
		burst: 0
	};
}
export function normalizeStressBreaks(raw: StressBreakState | undefined | null): StressBreakState {
	const base = emptyStressBreaks();
	if (!raw || typeof raw !== "object") return base;
	return {
		log: Array.isArray(raw.log) ? raw.log.slice(0, 12) : [],
		drops: Array.isArray(raw.drops) ? raw.drops : [],
		blur: Math.max(0, Math.round(Number(raw.blur) || 0)),
		patience: Math.max(0, Math.round(Number(raw.patience) || 0)),
		shake: Math.max(0, Math.round(Number(raw.shake) || 0)),
		mind: Math.max(0, Math.round(Number(raw.mind) || 0)),
		flee: Math.max(0, Math.round(Number(raw.flee) || 0)),
		weak: Math.max(0, Math.round(Number(raw.weak) || 0)),
		burst: Math.max(0, Math.round(Number(raw.burst) || 0))
	};
}
export function latestStressBreak(character: Character): StressBreak | undefined {
	return normalizeStressBreaks(character.stressBreaks).log[0];
}
function droppableWeapons(character: Character) {
	return (character.weapons ?? []).filter((row) => row?.name && !KEPT_GEAR.test(row.name));
}
function droppableItems(character: Character) {
	return (character.items ?? []).filter((name) => name.trim() && !KEPT_GEAR.test(name));
}
function pick<T>(list: T[]): T | undefined {
	if (list.length === 0) return void 0;
	return list[Math.floor(Math.random() * list.length)];
}
function uid() {
	return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
function skillHits(skill: string, tags: string[]) {
	return tags.some((tag) => skill.includes(tag));
}
export function isSocialSkill(skill: string) {
	return skillHits(skill, SOCIAL_TAGS);
}
export function burstReady(breaks: StressBreakState | undefined) {
	return normalizeStressBreaks(breaks).burst > 0;
}
export function hasBurstAdvantage(skill: string, breaks: StressBreakState | undefined) {
	return burstReady(breaks) && !isSocialSkill(skill);
}
export function breakPenaltyFor(skill: string, breaks: StressBreakState | undefined, tune: StressTune = stressTune) {
	const name = breakSkillName(skill);
	const state = normalizeStressBreaks(breaks);
	let n = 0;
	if (state.blur && skillHits(name, SKILL_TAGS.blur)) n += tune.blur.penalty * state.blur;
	if (state.patience && skillHits(name, SKILL_TAGS.patience)) n += tune.patience.penalty * state.patience;
	if (state.shake && skillHits(name, SKILL_TAGS.shake)) n += tune.shake.penalty * state.shake;
	if (state.mind && skillHits(name, SKILL_TAGS.mind)) n += tune.mind.penalty * state.mind;
	if (state.weak && skillHits(name, SKILL_TAGS.weak)) n += tune.weak.penalty * state.weak;
	return n;
}
export function activeBreakLabels(breaks: StressBreakState | undefined, tune: StressTune = stressTune) {
	const state = normalizeStressBreaks(breaks);
	const rows: { key: BreakStatusKey; title: string; detail: string; stacks: number }[] = [];
	const push = (key: BreakStatusKey, stacks: number, row: StressTuneRow) => {
		if (!stacks) return;
		rows.push({
			key,
			title: row.title,
			detail: row.penalty ? `${row.detail} ${row.penalty}` : row.detail,
			stacks,
		});
	};
	push("blur", state.blur, tune.blur);
	push("patience", state.patience, tune.patience);
	push("shake", state.shake, tune.shake);
	push("mind", state.mind, tune.mind);
	push("flee", state.flee, tune.flee);
	push("weak", state.weak, tune.weak);
	push("burst", state.burst, tune.burst);
	return rows;
}
function pushLog(state: StressBreakState, event: StressBreak) {
	return {
		...state,
		log: [event, ...state.log].slice(0, 12)
	};
}
function applyKind(character: Character, kind: StressBreakKind) {
	const now = Date.now();
	const state = normalizeStressBreaks(character.stressBreaks);
	const event = (title: string, detail: string, session = false) => ({
		id: uid(),
		kind,
		at: now,
		title,
		detail,
		session
	});
	if (kind === "hp") {
		const hp = {
			...character.hp,
			current: Math.max(0, Math.min(character.hp?.max ?? 0, (character.hp?.current ?? 0) - 1))
		};
		return {
			...character,
			hp,
			stressBreaks: pushLog(state, event("失血", "固定 −1 生命。"))
		};
	}
	if (kind === "energy") {
		const energy = {
			...character.energy,
			current: Math.max(0, Math.min(character.energy?.max ?? 0, (character.energy?.current ?? 0) - 1))
		};
		return {
			...character,
			energy,
			stressBreaks: pushLog(state, event("虛脫", "固定 −1 能量。"))
		};
	}
	if (kind === "drop-weapon") {
		const weapon = pick(droppableWeapons(character));
		if (!weapon) return applyKind(character, "hp");
		const drop = {
			id: uid(),
			kind: "weapon" as const,
			name: weapon.name,
			weapon,
			note: "武器脫手，需花動作拾取"
		};
		return {
			...character,
			weapons: character.weapons.filter((row) => row !== weapon),
			stressBreaks: {
				...pushLog(state, event("武器脫手", `「${weapon.name}」掉在地上，需花動作拾取。`)),
				drops: [...state.drops, drop]
			}
		};
	}
	if (kind === "drop-item") {
		const name = pick(droppableItems(character));
		if (!name) return applyKind(character, "energy");
		const drop = {
			id: uid(),
			kind: "item" as const,
			name,
			note: "道具掉落或損壞，可之後找回"
		};
		const gone = character.items.indexOf(name);
		const items = character.items.filter((_, i) => i !== gone);
		return {
			...character,
			items,
			stressBreaks: {
				...pushLog(state, event("道具掉落", `「${name}」掉落或損壞，之後可以找回。`)),
				drops: [...state.drops, drop]
			}
		};
	}
	if (kind === "blur") return {
		...character,
		stressBreaks: pushLog({
			...state,
			blur: state.blur + 1
		}, event("視覺模糊", "觀察、搜查、痕跡相關檢定 −2，維持到 session 結束。", true))
	};
	if (kind === "patience") return {
		...character,
		stressBreaks: pushLog({
			...state,
			patience: state.patience + 1
		}, event("失去耐心", "道理、談判、騙術相關檢定 −2，維持到 session 結束。", true))
	};
	if (kind === "shake") return {
		...character,
		stressBreaks: pushLog({
			...state,
			shake: state.shake + 1
		}, event("手抖", "近戰、射擊、制服相關檢定 −2，維持到 session 結束。", true))
	};
	if (kind === "mind") return {
		...character,
		stressBreaks: pushLog({
			...state,
			mind: state.mind + 1
		}, event("心緒不靈", "直覺、預感、專注相關檢定 −2，維持到 session 結束。", true))
	};
	if (kind === "flee") return {
		...character,
		stressBreaks: pushLog({
			...state,
			flee: state.flee + 1
		}, event("強制逃離", "立刻離開戰鬥。本回合不能再攻擊，必須撤離。", true))
	};
	if (kind === "weak") return {
		...character,
		stressBreaks: pushLog({
			...state,
			weak: state.weak + 1
		}, event("虛弱", "恐嚇、運動、領導相關檢定 −2。不會因休息解除。", true))
	};
	if (kind === "restore") {
		const max = character.energy?.max ?? 0;
		const energy = {
			...character.energy,
			current: Math.max(0, Math.min(max, (character.energy?.current ?? 0) + 1))
		};
		return {
			...character,
			energy,
			stressBreaks: pushLog(state, event("回氣", "回復 1 點能量。"))
		};
	}
	if (kind === "burst") return {
		...character,
		stressBreaks: pushLog({
			...state,
			burst: state.burst + 1
		}, event("爆發", "下一個非社交檢定獲得優勢。"))
	};
	if (kind === "scold") return {
		...character,
		stressBreaks: pushLog(state, event("罵單人", "對一名對象破口大罵。選一個人進行壓力檢定；失敗者壓力 +1。"))
	};
	return {
		...character,
		stressBreaks: pushLog(state, event("發隊友脾氣", "全部隊友進行壓力檢定；失敗者壓力 +1。"))
	};
}
export function rollStressBreak(character: Character, scene: StressBreakScene = "combat") {
	return applyKind(character, pick((scene === "calm" ? CALM_BREAK_KINDS : COMBAT_BREAK_KINDS).filter((kind) => {
		if (kind === "drop-weapon") return droppableWeapons(character).length > 0;
		if (kind === "drop-item") return droppableItems(character).length > 0;
		return true;
	})) ?? "hp");
}
export function recoverStressDrop(character: Character, dropId: string) {
	const state = normalizeStressBreaks(character.stressBreaks);
	const drop = state.drops.find((row) => row.id === dropId);
	if (!drop) return character;
	const next = state.drops.filter((row) => row.id !== dropId);
	if (drop.kind === "weapon") {
		const weapon = drop.weapon ?? {
			name: drop.name,
			range: "",
			damage: "",
			maxDamage: "",
			req: "",
			law: ""
		};
		return {
			...character,
			weapons: [...character.weapons, weapon],
			stressBreaks: {
				...state,
				drops: next
			}
		};
	}
	return {
		...character,
		items: [...character.items, drop.name],
		stressBreaks: {
			...state,
			drops: next
		}
	};
}
export function markBreakTarget(character: Character, breakId: string, targetName: string) {
	const state = normalizeStressBreaks(character.stressBreaks);
	return {
		...character,
		stressBreaks: {
			...state,
			log: state.log.map((row) => row.id === breakId ? {
				...row,
				targetName,
				detail: `罵了「${targetName}」。對方進行壓力檢定；失敗者壓力 +1。`
			} : row)
		}
	};
}
export function clearBreakStatus(character: Character, key: BreakStatusKey) {
	const state = normalizeStressBreaks(character.stressBreaks);
	if (!state[key]) return character;
	return {
		...character,
		stressBreaks: {
			...state,
			[key]: 0
		}
	};
}
export function discardStressDrop(character: Character, dropId: string) {
	const state = normalizeStressBreaks(character.stressBreaks);
	if (!state.drops.some((row) => row.id === dropId)) return character;
	return {
		...character,
		stressBreaks: {
			...state,
			drops: state.drops.filter((row) => row.id !== dropId)
		}
	};
}
export function clearAllBreaks(character: Character) {
	const state = normalizeStressBreaks(character.stressBreaks);
	if (state.log.length === 0 && state.drops.length === 0 && !state.blur && !state.patience && !state.shake && !state.mind && !state.flee && !state.weak && !state.burst) return character;
	return {
		...character,
		stressBreaks: emptyStressBreaks()
	};
}
