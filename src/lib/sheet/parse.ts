// Recovered from the last production bundle after an accidental overwrite.
// @ts-nocheck
import { findElement } from "./elements.ts";
import { canonicalCitizenId, makeCitizenId } from "./citizen.ts";
import { normalizeMarks, normalizeParts, partsForCharacter } from "./vitals.ts";
import { readHpMigration } from "./hp-rules.ts";
import { cashBalance } from "./cash.ts";
import { readGearLoadout, starterGear } from "./gear.ts";
import { clearAllBreaks, normalizeStressBreaks, rollStressBreak } from "./stress-break.ts";
import { toPhysique } from "./physique.ts";
import { FIGURE_MAX, cleanDollDance, cleanDollLook } from "./figures.ts";
import type { Character, Resource, RosterEntry } from "./types.ts";
import { TRAIT_TONES } from "./types.ts";

export type Grid = string[][];

var SKIP_ITEM = /物品|道具|名稱|描述/;
export function stripMarks(value) {
	return String(value ?? "").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}⭐✨]/gu, "").replace(/\s+/g, " ").trim();
}
function at(grid, r, c) {
	return String(grid[r]?.[c] ?? "").trim();
}
function nonempty(value) {
	return Boolean(value && value.trim());
}
function num(value) {
	const n = Number.parseFloat(String(value).replace(/[^\d.-]/g, ""));
	return Number.isFinite(n) ? Math.round(n) : 0;
}
function findRow(grid, re) {
	for (let r = 0; r < grid.length; r += 1) {
		const row = grid[r] ?? [];
		for (let c = 0; c < row.length; c += 1) if (re.test(at(grid, r, c))) return r;
	}
	return -1;
}
function findSpellRow(grid) {
	for (let r = 0; r < grid.length; r += 1) {
		const row = grid[r] ?? [];
		for (let c = 0; c < row.length; c += 1) {
			const v = at(grid, r, c);
			if (/SPELLS/i.test(v) || v.includes("術式 SPELLS")) return r;
		}
	}
	return -1;
}
function labeledNumOpt(grid, re) {
	for (let r = 0; r < grid.length; r += 1) {
		const row = grid[r] ?? [];
		for (let c = 0; c < row.length; c += 1) {
			const cell = at(grid, r, c);
			if (!re.test(cell)) continue;
			if (re.source.includes("知識點") && /最大|現在/.test(cell) && !/最大|現在/.test(re.source)) continue;
			for (let k = c + 1; k <= c + 6 && k < row.length; k += 1) {
				const next = at(grid, r, k);
				if (!next) continue;
				if (/^-?\d+(\.0)?$/.test(next)) return num(next);
			}
		}
	}
	return null;
}
function labeledNum(grid, re, fallback) {
	return labeledNumOpt(grid, re) ?? fallback;
}
function lastLabeled(grid, re) {
	let found = null;
	for (let r = 0; r < grid.length; r += 1) {
		const row = grid[r] ?? [];
		for (let c = 0; c < row.length; c += 1) {
			if (!re.test(stripMarks(at(grid, r, c)))) continue;
			for (let k = c + 1; k <= c + 4 && k < row.length; k += 1) {
				const next = at(grid, r, k);
				if (/^-?\d+(\.0)?$/.test(next)) found = num(next);
			}
		}
	}
	return found;
}
function isSection(value) {
	return /ATTRIBUTES|WEAPONS|SPELLS|CLASS TRAITS|SUBORDINATES|RELATIONSHIPS|快速行動|快速反應|社交行動/.test(value);
}
function isTruthyFlag(value) {
	return /^(1|true|yes|y|是|✓|✔|有)$/i.test(value.trim());
}
function headerRow(grid) {
	const hit = findRow(grid, /^角色資料$/);
	return hit >= 0 ? hit : 2;
}
function collectTags(grid, h) {
	const row = h > 0 ? h - 1 : 0;
	return [
		1,
		8,
		14
	].map((c) => stripMarks(at(grid, row, c))).filter(Boolean);
}
function collectTraits(grid, h) {
	return [
		1,
		2,
		4,
		6
	].map((c) => stripMarks(at(grid, h + 4, c))).filter((v, i, all) => v || i < all.length);
}
function collectAttributes(grid) {
	const start = findRow(grid, /ATTRIBUTES/);
	if (start < 0) return [];
	const out = [];
	let blanks = 0;
	for (let r = start + 1; r < grid.length; r += 1) {
		const head = at(grid, r, 1);
		const skillName = stripMarks(at(grid, r, 4));
		if (isSection(head) || isSection(at(grid, r, 0))) break;
		if (!head && !skillName) {
			blanks += 1;
			if (blanks >= 2) break;
			continue;
		}
		blanks = 0;
		if (/^(屬性|技能|名稱)$/.test(head) && !at(grid, r, 2) && !skillName) continue;
		const name = stripMarks(head);
		if (!name && !skillName) continue;
		const specialties = [
			7,
			11,
			14,
			18
		].map((c) => stripMarks(at(grid, r, c))).filter(Boolean);
		out.push({
			name,
			value: num(at(grid, r, 2)),
			skillName,
			skillValue: num(at(grid, r, 5)),
			specialties
		});
	}
	return out;
}
function collectWeapons(grid) {
	const start = findRow(grid, /WEAPONS/);
	if (start < 0) return [];
	const out = [];
	for (let r = start + 2; r < grid.length; r += 1) {
		const name = stripMarks(at(grid, r, 1));
		if (isSection(at(grid, r, 1)) || isSection(name)) break;
		if (!name || name === "武器" || name === "無" || name === "名稱") continue;
		out.push({
			name,
			range: at(grid, r, 3),
			damage: at(grid, r, 5) || defaultDamage(name),
			maxDamage: at(grid, r, 7),
			req: at(grid, r, 9),
			law: at(grid, r, 11)
		});
	}
	return out;
}
function defaultDamage(name) {
	if (name.includes("拳")) return "1d2";
	if (name.includes("匕首")) return "1d4";
	if (name.includes("萬用")) return "1d4";
	if (name.includes("金屬")) return "1d6";
	if (name.includes("氣槍")) return "1d2";
	return "";
}
function collectArmors(grid) {
	const start = findRow(grid, /WEAPONS/);
	if (start < 0) return [];
	const out = [];
	for (let r = start + 2; r < grid.length; r += 1) {
		if (isSection(at(grid, r, 1))) break;
		const name = stripMarks(at(grid, r, 13));
		if (!name || name === "無" || name === "護甲") continue;
		out.push({
			name,
			armor: at(grid, r, 16) || "0",
			req: at(grid, r, 18),
			law: at(grid, r, 20),
			slot: /盾/.test(name) ? "shield" : "body"
		});
	}
	return out;
}
function equipped(armors) {
	const body = armors.find((a) => a.slot !== "shield");
	const shield = armors.find((a) => a.slot === "shield");
	return [{
		name: body?.name ?? "",
		armor: body?.armor ?? "0",
		req: body?.req ?? "",
		law: body?.law ?? "",
		slot: "body"
	}, {
		name: shield?.name ?? "",
		armor: shield?.armor ?? "0",
		req: shield?.req ?? "",
		law: shield?.law ?? "",
		slot: "shield"
	}];
}
function collectClassTraits(grid) {
	const start = findRow(grid, /CLASS TRAITS/);
	if (start < 0) return [];
	const out = [];
	for (let r = start + 1; r < grid.length; r += 1) {
		const name = stripMarks(at(grid, r, 1));
		if (!name || isSection(name)) break;
		const tone = at(grid, r, 14);
		out.push({
			name,
			desc: at(grid, r, 2),
			tone: TRAIT_TONES.includes(tone) ? tone : ""
		});
	}
	return out;
}
function collectSubordinates(grid) {
	const start = findRow(grid, /SUBORDINATES/);
	if (start < 0) return [];
	const out = [];
	for (let r = start + 1; r < grid.length; r += 1) {
		const name = stripMarks(at(grid, r, 1));
		if (!name || isSection(name)) break;
		out.push({
			name,
			desc: at(grid, r, 2)
		});
	}
	return out;
}
export function realRelationships(rows) {
	return (rows ?? []).filter((row) => {
		const name = String(row?.name ?? "").trim();
		return name && name !== "先攻" && !/^先攻值?$/.test(name);
	});
}
function collectRelationships(grid) {
	const start = findRow(grid, /RELATIONSHIPS/);
	if (start < 0) return [];
	const out = [];
	for (let r = start + 2; r < grid.length; r += 1) {
		const name = stripMarks(at(grid, r, 1));
		if (!name || isSection(name) || name === "先攻" || name === "名稱") break;
		out.push({
			name,
			relation: at(grid, r, 3),
			level: at(grid, r, 5),
			desc: at(grid, r, 7),
			effect: at(grid, r, 16)
		});
	}
	return realRelationships(out);
}
function collectFrom(grid, start, count) {
	if (start < 0) return [];
	const out = [];
	for (let r = start + 1; r < Math.min(grid.length, start + 1 + count); r += 1) {
		const value = stripMarks(at(grid, r, 1));
		if (!value || isSection(value)) break;
		out.push(value);
	}
	return out;
}
function resolveElement(name, icon) {
	const named = findElement(name);
	if (named) return named.name;
	const fromIcon = findElement(icon);
	if (fromIcon) return fromIcon.name;
	return stripMarks(name || icon);
}
export function parseCharacter(tabId, grid): Character {
	const h = headerRow(grid);
	const tags = collectTags(grid, h);
	const traits = collectTraits(grid, h).filter(Boolean);
	const attributes = collectAttributes(grid);
	const weapons = collectWeapons(grid);
	const armors = equipped(collectArmors(grid));
	const spellHeader = findSpellRow(grid);
	const s0 = spellHeader >= 0 ? spellHeader : h + 24;
	const personality = [at(grid, s0 + 2, 11), at(grid, s0 + 2, 13)].filter(Boolean);
	const cantrips = [];
	for (let r = s0 + 3; r <= s0 + 4; r += 1) {
		const name = at(grid, r, 1);
		if (nonempty(name) && !name.includes("⭐") && !name.includes("等級")) cantrips.push({
			name: stripMarks(name),
			desc: at(grid, r, 2)
		});
	}
	const spells = [];
	for (let r = s0 + 6; r <= s0 + 14; r += 1) {
		const name = at(grid, r, 1);
		if (!nonempty(name) || name.includes("⭐") || name.includes("等級")) continue;
		spells.push({
			name: stripMarks(name),
			desc: at(grid, r, 2),
			quick: isTruthyFlag(at(grid, r, 10)),
			quickEffect: at(grid, r, 11),
			expert: isTruthyFlag(at(grid, r, 12)),
			expertEffect: at(grid, r, 13)
		});
	}
	const items = [];
	const seen = /* @__PURE__ */ new Set();
	for (let r = s0 + 1; r <= s0 + 4; r += 1) for (const c of [16, 19]) {
		const v = stripMarks(at(grid, r, c));
		if (v && !SKIP_ITEM.test(v) && !seen.has(v)) {
			seen.add(v);
			items.push(v);
		}
	}
	const hpLabel = at(grid, h, 18).includes("HP") ? "HP" : "生命";
	const stressLabel = at(grid, h + 4, 18).includes("意志") ? "意志" : "壓力";
	let followers = "";
	for (let r = 0; r < grid.length; r += 1) {
		const row = grid[r] ?? [];
		for (let c = 0; c < row.length; c += 1) {
			const v = at(grid, r, c);
			if (/^手下[:：]/.test(v)) {
				followers = v.replace(/^手下[:：]\s*/, "");
				break;
			}
		}
		if (followers) break;
	}
	const specialties = [
		1,
		2,
		3
	].map((n) => ({
		label: `強項${n}`,
		value: ""
	}));
	for (let r = 0; r < grid.length; r += 1) for (let c = 0; c < (grid[r]?.length ?? 0); c += 1) {
		const cell = at(grid, r, c);
		const hit = cell.match(/^(?:專長|強項|强項)\s*([123])/);
		if (!hit) continue;
		const idx = Number(hit[1]) - 1;
		for (let k = c + 1; k <= c + 4; k += 1) {
			const next = stripMarks(at(grid, r, k));
			if (next && next !== "沒有") {
				specialties[idx] = {
					label: cell,
					value: next
				};
				break;
			}
		}
	}
	let weakness = null;
	for (let r = 0; r < grid.length; r += 1) for (let c = 0; c < (grid[r]?.length ?? 0); c += 1) {
		if (!/^弱點/.test(at(grid, r, c))) continue;
		for (let k = c + 1; k <= c + 4; k += 1) {
			const next = stripMarks(at(grid, r, k));
			if (next) {
				weakness = {
					name: next,
					effect: ""
				};
				break;
			}
		}
	}
	return {
		tabId,
		title: at(grid, 0, 1),
		name: at(grid, h + 1, 1) || tabId,
		tags,
		age: at(grid, h + 2, 1).replace(/\.0$/, ""),
		gender: at(grid, h + 2, 2),
		physique: at(grid, h + 2, 4),
		height: at(grid, h + 2, 6),
		occupation: at(grid, h + 3, 1),
		traits,
		affiliation: at(grid, h + 5, 1),
		origin: at(grid, h + 6, 1),
		alignment: at(grid, h + 6, 2),
		legality: at(grid, h + 6, 4),
		wealth: at(grid, h + 6, 6),
		bio: at(grid, h + 7, 1),
		followers,
		specialties: specialties.filter((row) => row.value),
		weakness,
		hp: {
			current: labeledNum(grid, /現在生命/, num(at(grid, h, 20))),
			max: labeledNum(grid, /最大生命/, num(at(grid, h, 16))),
			label: hpLabel
		},
		energy: {
			current: labeledNum(grid, /現在能量/, num(at(grid, h + 2, 20))),
			max: labeledNum(grid, /最大能量/, num(at(grid, h + 2, 16))),
			label: "能量"
		},
		stress: {
			current: labeledNum(grid, /現在壓力|現在意志/, num(at(grid, h + 4, 20))),
			max: labeledNum(grid, /最大壓力|最大意志/, num(at(grid, h + 4, 16))),
			label: stressLabel
		},
		leadership: {
			current: labeledNum(grid, /現在領導/, num(at(grid, h + 7, 20))),
			max: labeledNum(grid, /最大領導/, num(at(grid, h + 7, 16))),
			label: "領導"
		},
		knowledge: (() => {
			const max = labeledNumOpt(grid, /知識點最大|最大知識點/) ?? labeledNumOpt(grid, /^知識點$/) ?? 0;
			return {
				current: labeledNumOpt(grid, /現在知識點/) ?? max,
				max,
				label: "知識點"
			};
		})(),
		morale: 0,
		moraleAxes: { lawful: 0, free: 0, good: 0, evil: 0 },
		gmChecks: [false, false, false, false, false],
		armor: labeledNum(grid, /總護甲/, num(at(grid, h + 6, 16))),
		jump: labeledNum(grid, /跳躍力|^跳躍$/, num(at(grid, h + 6, 20))),
		initiative: lastLabeled(grid, /^先攻值?$/) ?? 0,
		attributes,
		weapons,
		armors,
		elementProficiency: num(at(grid, s0 + 1, 3)),
		elementIcon: at(grid, s0 + 1, 4),
		elementName: resolveElement(at(grid, s0 + 1, 5), at(grid, s0 + 1, 4)),
		personality,
		cantrips,
		spells,
		items,
		classTraits: collectClassTraits(grid),
		subordinates: collectSubordinates(grid),
		relationships: collectRelationships(grid),
		quickActions: collectFrom(grid, findRow(grid, /快速行動/), 6),
		reactions: collectFrom(grid, findRow(grid, /快速反應/), 4),
		socialActions: collectFrom(grid, findRow(grid, /社交行動/), 6),
		sessionLogs: [],
		nativeStressMax: labeledNum(grid, /最大壓力|最大意志/, num(at(grid, h + 4, 16))),
		nativeEnergyMax: labeledNum(grid, /最大能量/, num(at(grid, h + 2, 16))),
		portrait: null
	};
}
function emptyResource(label) {
	return {
		current: 0,
		max: 0,
		label
	};
}
export function clampResource(resource): Resource {
	const label = resource?.label || "";
	const max = Math.max(0, Math.round(Number(resource?.max) || 0));
	return {
		current: Math.max(0, Math.min(max, Math.round(Number(resource?.current) || 0))),
		max,
		label
	};
}
/** Morale 士氣：單一數字，預設 0，clamp 0..99，冇 max（99 只係上限保護，唔係上限值）。 */
export function clampMorale(value): number {
	return Math.max(0, Math.min(99, Math.round(Number(value) || 0)));
}
/** Morale 四軸（守法／自由／善良／邪惡）：逐軸 clamp 0..99，缺省全 0。 */
export function normalizeMoraleAxes(value): { lawful: number; free: number; good: number; evil: number } {
	const row = value && typeof value === "object" ? value : {};
	return {
		lawful: clampMorale(row.lawful),
		free: clampMorale(row.free),
		good: clampMorale(row.good),
		evil: clampMorale(row.evil),
	};
}
/** GM 手動標記：永遠正規化成啱啱 5 個 boolean，舊卡缺省全空。 */
export function normalizeGmChecks(value): boolean[] {
	const rows = Array.isArray(value) ? value : [];
	return [0, 1, 2, 3, 4].map((i) => rows[i] === true);
}
function notesOf(rows) {
	if (!Array.isArray(rows)) return [];
	return rows.map((row) => {
		const item = row;
		const title = String(item?.title ?? "").trim();
		if (!title) return null;
		return {
			id: String(item?.id || title).slice(0, 40),
			title: title.slice(0, 40),
			detail: String(item?.detail ?? "").slice(0, 240),
			at: Number(item?.at) || 0
		};
	}).filter((row) => Boolean(row)).slice(0, 24);
}
function numberBank(raw) {
	if (!raw || typeof raw !== "object") return {};
	const out = {};
	for (const [key, value] of Object.entries(raw)) {
		const name = key.trim().slice(0, 40);
		const n = Math.max(0, Math.round(Number(value) || 0));
		if (name && n > 0) out[name] = n;
	}
	return out;
}
function rankBank(raw) {
	if (!raw || typeof raw !== "object") return {};
	const out = {};
	for (const [key, value] of Object.entries(raw)) {
		const name = key.trim().slice(0, 40);
		if (!name || !value || typeof value !== "object") continue;
		const row = value;
		out[name] = {
			quick: Boolean(row.quick),
			expert: Boolean(row.expert),
			value: Math.max(0, Math.round(Number(row.value) || 0))
		};
	}
	return out;
}
function textBank(raw, limit = 4e3) {
	if (!raw || typeof raw !== "object") return {};
	const out = {};
	for (const [key, value] of Object.entries(raw)) {
		const name = key.trim().slice(0, 80);
		const text = String(value ?? "").slice(0, limit);
		if (name && text.trim()) out[name] = text;
	}
	return out;
}
function nameList(raw) {
	if (!Array.isArray(raw)) return [];
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	for (const row of raw) {
		const name = String(row ?? "").trim().slice(0, 24);
		if (!name || seen.has(name)) continue;
		seen.add(name);
		out.push(name);
		if (out.length >= 24) break;
	}
	return out;
}
function bitBank(raw) {
	if (!raw || typeof raw !== "object") return {};
	const out = {};
	for (const [key, value] of Object.entries(raw)) {
		const id = key.trim().slice(0, 80);
		if (!id || !value || typeof value !== "object") continue;
		const row = value;
		const bit = {
			relation: String(row.relation ?? "").slice(0, 80),
			intel: String(row.intel ?? "").slice(0, 80),
			clue: String(row.clue ?? "").slice(0, 80),
			item: String(row.item ?? "").slice(0, 80)
		};
		if (bit.relation || bit.intel || bit.clue || bit.item) out[id] = bit;
	}
	return out;
}
export function mergeAttributeRows(stored, fresh) {
	const used = /* @__PURE__ */ new Set();
	const out = [];
	for (const row of fresh) {
		const key = row.skillName.trim();
		const hit = stored.findIndex((item, index) => !used.has(index) && key && item.skillName.trim() === key);
		if (hit < 0) {
			out.push(row);
			continue;
		}
		used.add(hit);
		const prev = stored[hit];
		out.push({
			name: row.name || prev.name,
			value: prev.value,
			skillName: row.skillName || prev.skillName,
			skillValue: prev.skillValue,
			specialties: row.specialties.length ? row.specialties : prev.specialties
		});
	}
	for (let index = 0; index < stored.length; index += 1) {
		if (used.has(index)) continue;
		const row = stored[index];
		if (!row.skillName.trim() && !row.name.trim()) continue;
		if (fresh.some((item) => item.skillName.trim() && item.skillName.trim() === row.skillName.trim())) continue;
		out.push(row);
	}
	return out;
}
function styleIndex(value) {
	const n = Number(value);
	if (!Number.isInteger(n) || n < 0 || n > 9) return -1;
	return n;
}
function normalizeLook(raw) {
	const look = raw ?? {};
	const list = (rows) => Array.isArray(rows) ? rows.map((row) => String(row).trim()).filter(Boolean).slice(0, 12) : [];
	const idList = (rows) => Array.isArray(rows) ? [...new Set(rows.map((row) => String(row).trim()).filter(Boolean))].slice(0, 400) : [];
	const build = look.build === "瘦" || look.build === "壯" ? look.build : "";
	const rendered = String(look.rendered ?? "");
	return {
		build,
		face: String(look.face ?? "").slice(0, 20),
		expression: String(look.expression ?? "").slice(0, 24),
		clothes: String(look.clothes ?? "").slice(0, 40),
		hair: String(look.hair ?? "").slice(0, 20),
		hat: String(look.hat ?? "").slice(0, 24),
		pose: String(look.pose ?? "").slice(0, 24),
		shoes: String(look.shoes ?? "").slice(0, 24),
		accessory: String(look.accessory ?? "").slice(0, 24),
		coat: String(look.coat ?? "").slice(0, 24),
		motion: String(look.motion ?? "").slice(0, 24),
		scene: String(look.scene ?? "").slice(0, 400),
		fx: [
			"rain",
			"snow",
			"ice",
			"wind",
			"spot",
			"stars",
			"petals",
			"bolt",
			"cute",
			"mist"
		].includes(String(look.fx ?? "")) ? String(look.fx) : "",
		place: Math.min(100, Math.max(0, Math.round(Number(look.place ?? 50) || 50))),
		zoom: Math.min(2.6, Math.max(1, Number(look.zoom) || 1.5)),
		zoomX: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(look.zoomX)) ? Number(look.zoomX) : 50))),
		zoomY: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(look.zoomY)) ? Number(look.zoomY) : 30))),
		bodyScale: Math.min(2.6, Math.max(1, Number(look.bodyScale) || 1.5)),
		bodyY: Math.min(100, Math.max(0, Math.round(Number.isFinite(Number(look.bodyY)) ? Number(look.bodyY) : 50))),
		edge: look.edge === "white" ? "white" : Boolean(look.edge),
		inkIndex: styleIndex(look.inkIndex),
		fontIndex: styleIndex(look.fontIndex),
		rev: Math.max(0, Math.round(Number(look.rev) || 0)),
		unlocked: idList(look.unlocked),
		blocked: idList(look.blocked),
		clothesUnlocked: list(look.clothesUnlocked),
		hairUnlocked: list(look.hairUnlocked),
		facesUnlocked: list(look.facesUnlocked),
		rendered: rendered.startsWith("data:image") && rendered.length < 7e5 ? rendered : ""
	};
}
function normalizeDowntime(raw, cash) {
	return {
		intel: notesOf(raw?.intel),
		clues: notesOf(raw?.clues),
		cash,
		cashInitialized: true,
		blackMarketKnown: Boolean(raw?.blackMarketKnown),
		blackMarketAccess: Boolean(raw?.blackMarketAccess),
		secondaryElement: String(raw?.secondaryElement ?? "").slice(0, 20),
		wounds: Array.isArray(raw?.wounds) ? raw.wounds.map((row) => String(row).trim()).filter(Boolean).slice(0, 8) : [],
		crafted: Array.isArray(raw?.crafted) ? raw.crafted.map((row) => String(row).trim()).filter(Boolean).slice(0, 12) : [],
		stories: notesOf(raw?.stories),
		journals: textBank(raw?.journals),
		missionBits: bitBank(raw?.missionBits),
		titleUnlocked: nameList(raw?.titleUnlocked),
		titleWorn: nameList(raw?.titleWorn).slice(0, 3),
		skillBank: numberBank(raw?.skillBank),
		attrBank: numberBank(raw?.attrBank),
		bondBank: numberBank(raw?.bondBank),
		abilityRanks: rankBank(raw?.abilityRanks),
		rumor: Math.max(0, Math.round(Number(raw?.rumor) || 0)),
		rumorKnown: Boolean(raw?.rumorKnown),
		storyUnlocked: Boolean(raw?.storyUnlocked),
		look: normalizeLook(raw?.look)
	};
}
export function poolLabels(elementName): [string, string] {
	const name = String(elementName ?? "").trim();
	if (name === "電") return ["電池", "特殊能量2"];
	if (name === "生命") return ["生命能量", "特殊能量2"];
	return ["特殊能量1", "特殊能量2"];
}
export function characterPools(character): [Resource, Resource] {
	const raw = Array.isArray(character?.pools) ? character.pools : [];
	const labels = poolLabels(character?.elementName);
	return [0, 1].map((index) => clampResource({
		current: raw[index]?.current ?? 0,
		max: raw[index]?.max ?? 0,
		label: labels[index]
	}));
}
export function hasSpecialEnergy(character) {
	const name = String(character?.elementName ?? "").trim();
	if (name === "電" || name === "生命") return true;
	return characterPools(character).some((pool) => pool.current > 0 || pool.max > 0);
}
export function cleanDollTalk(value) {
	const rows = Array.isArray(value)
		? value.map((row) => Array.from(String(row ?? "").trim()).slice(0, 20).join("")).filter(Boolean).slice(0, 3)
		: [];
	return rows.length ? rows : ["還未想好說什麼"];
}
export function ensureCharacter(character): Character {
	const c = character ?? {
		tabId: "",
		name: ""
	};
	return {
		...c,
		tabId: c.tabId || "",
		name: c.name || "",
		physique: c.physique ? toPhysique(String(c.physique), c.gender, c.height) : "",
		hp: clampResource({
			...emptyResource("生命"),
			...c.hp ?? {}
		}),
		energy: clampResource({
			...emptyResource("能量"),
			...c.energy ?? {}
		}),
		stress: clampResource({
			...emptyResource("壓力"),
			...c.stress ?? {}
		}),
		leadership: clampResource({
			...emptyResource("領導"),
			...c.leadership ?? {}
		}),
		knowledge: (() => {
			const base = clampResource({
				...emptyResource("知識點"),
				...c.knowledge ?? {}
			});
			const cap = knowledgePointMax(c) ?? 0;
			const max = cap > 0 ? Math.max(base.max, cap) : base.max > 0 ? base.max : 99;
			return clampResource({ ...base, max });
		})(),
		morale: clampMorale(c.morale),
		moraleAxes: normalizeMoraleAxes(c.moraleAxes),
		gmChecks: normalizeGmChecks(c.gmChecks),
		gearUnlocked: Array.isArray(c.gearUnlocked) ? [...new Set(c.gearUnlocked.map((k) => String(k).trim()).filter(Boolean))].slice(0, 500) : [],
		armor: Number(c.armor) || 0,
		jump: Number(c.jump) || 0,
		initiative: Number(c.initiative) || 0,
		items: c.items ?? [],
		weapons: c.weapons ?? [],
		armors: c.armors ?? [],
		gear: readGearLoadout(c.gear) ?? (c.coreRebuild === 1 ? starterGear() : undefined),
		sessionLogs: Array.isArray(c.sessionLogs) ? c.sessionLogs : [],
		downtime: normalizeDowntime(c.downtime, cashBalance(c)),
		stressBreaks: normalizeStressBreaks(c.stressBreaks),
		stressTemp: Math.max(0, Math.round(Number(c.stressTemp) || 0)),
		vitalsFormula: c.vitalsFormula === 3 ? 3 : c.vitalsFormula === 2 ? 2 : void 0,
		coreRebuild: c.coreRebuild === 1 ? 1 : void 0,
		coreRebuildAt: c.coreRebuild === 1 ? Math.max(0, Math.round(Number(c.coreRebuildAt) || 0)) : void 0,
		hpMigration: readHpMigration(c.hpMigration),
		downed: c.vitalsFormula === 3 ? Boolean(c.downed) : void 0,
		parts: normalizeParts(c.parts),
		partMarks: c.partMarks ? normalizeMarks(c.partMarks) : void 0,
		citizenId: canonicalCitizenId(c.citizenId) || makeCitizenId(c.origin || "", c.tabId || "x"),
		hpFigure: Number.isInteger(c.hpFigure) && c.hpFigure >= 0 && c.hpFigure <= FIGURE_MAX ? c.hpFigure : void 0,
		figureFace: Number.isInteger(c.figureFace) && c.figureFace >= 0 && c.figureFace <= 9 ? c.figureFace : void 0,
		dollTalk: cleanDollTalk(c.dollTalk),
		dollDance: cleanDollDance(c.dollDance) || void 0,
		dollLook: cleanDollLook(c.dollLook) || void 0,
		nameBlood: Boolean(c.nameBlood),
		playUpdatedAt: Number(c.playUpdatedAt) || 0,
		relationships: realRelationships(c.relationships),
		zoomPortrait: c.zoomPortrait ?? null,
		bodyPortrait: c.bodyPortrait ?? null,
		wornBody: c.wornBody ?? null,
		wornZoom: c.wornZoom ?? null,
		motionPortrait: c.motionPortrait ?? null,
		pools: characterPools(c)
	};
}
function resourceLabel(field) {
	if (field === "hp") return "生命";
	if (field === "energy") return "能量";
	if (field === "stress") return "壓力";
	if (field === "knowledge") return "知識點";
	return "領導";
}
export function knowledgePointMax(character) {
	const row = (character.attributes ?? []).find((attr) => /知識/.test(attr.skillName || "") || /知識/.test(attr.name || ""));
	if (!row) return null;
	const value = Math.round(Number(row.skillValue) || Number(row.value) || 0);
	return value > 0 ? value : null;
}
export function stressUntilCollapse(current, max, temp = 0) {
	let c = Math.max(0, Math.round(current));
	let m = Math.max(0, Math.round(max));
	const extra = Math.max(0, Math.round(temp));
	if (m <= 0 && extra <= 0) return 0;
	let points = 0;
	let guard = 0;
	let first = true;
	while (m > 0 && guard < 40) {
		const room = Math.max(0, m + (first ? extra : 0) - c);
		points += room;
		m -= 1;
		c = 0;
		first = false;
		guard += 1;
	}
	return points;
}
export function applyStat(character, field, value): Character {
	const prev = character[field] ?? emptyResource(resourceLabel(field));
	let max = Math.max(0, Math.round(Number(prev.max) || 0));
	if (field === "knowledge") {
		const cap = knowledgePointMax(character) ?? 0;
		if (cap > 0) max = Math.max(max, cap);
		else if (max <= 0) max = 99;
	}
	return {
		...character,
		[field]: clampResource({
			...prev,
			current: value,
			max,
			label: prev.label || resourceLabel(field)
		})
	};
}
export function applyResource(character, field, patch): Character {
	const prev = character[field] ?? emptyResource(resourceLabel(field));
	return {
		...character,
		[field]: clampResource({
			...prev,
			current: patch.current ?? prev.current,
			max: patch.max ?? prev.max,
			label: prev.label || resourceLabel(field)
		})
	};
}
export function sheetRestBaseline(character) {
	return {
		stressMax: Number.isFinite(character.nativeStressMax) ? Math.max(0, Math.round(Number(character.nativeStressMax))) : Math.max(0, character.stress.max - Math.max(0, Math.round(character.stressTemp || 0))),
		energyMax: Number.isFinite(character.nativeEnergyMax) ? Math.max(0, Math.round(Number(character.nativeEnergyMax))) : character.energy.max
	};
}
export function applyRest(character, baseline): Character {
	const energyMax = baseline.energyMax;
	const stressMax = baseline.stressMax;
	const healed = character.vitalsFormula === 3 ? null : character.parts || character.vitalsFormula === 2 ? partsForCharacter(character, { heal: true }) : null;
	const hpMax = healed ? healed.max : Math.max(0, Math.round(character.hp?.max ?? 0));
	const hpCurrent = healed ? healed.current : hpMax;
	return clearAllBreaks({
		...character,
		stressTemp: 0,
		nativeStressMax: stressMax,
		nativeEnergyMax: energyMax,
		stress: {
			...character.stress,
			max: stressMax,
			current: 0
		},
		energy: {
			...character.energy,
			max: energyMax,
			current: energyMax
		},
		hp: {
			...character.hp,
			max: hpMax,
			current: hpCurrent
		},
		parts: healed ? healed.parts : character.parts,
		partMarks: healed ? void 0 : character.partMarks
	});
}
export function applyStressBreak(character, scene = "combat"): Character {
	const temp = Math.max(0, Math.round(character.stressTemp || 0));
	const base = Math.max(0, character.stress.max - temp);
	return rollStressBreak({
		...character,
		stressTemp: 0,
		stress: {
			...character.stress,
			max: Math.max(0, base - 1),
			current: 0
		},
		energy: {
			...character.energy,
			max: character.energy.max + 1
		}
	}, scene);
}
export function formatFollowersLine(name, desc) {
	const n = name.trim();
	const d = desc.trim();
	if (!n && !d) return "";
	return d ? `${n}｜${d}` : n;
}
export function parseFollowersLine(line) {
	const text = String(line ?? "").replace(/^手下[:：]\s*/, "").trim();
	if (!text) return [];
	return text.split(/[、,]/).map((part) => {
		const [name, desc] = part.split(/[|｜]/);
		return {
			name: (name ?? "").trim(),
			desc: (desc ?? "").trim()
		};
	}).filter((row) => row.name);
}
export function toRosterEntry(character): RosterEntry {
	return {
		id: character.tabId,
		name: character.name,
		tags: character.tags ?? [],
		occupation: character.occupation ?? "",
		affiliation: character.affiliation ?? "",
		portrait: character.portrait ?? null,
		cash: cashBalance(character),
		citizenId: character.citizenId,
		titles: character.downtime?.titleUnlocked ?? [],
		hp: character.hp,
		energy: character.energy,
		stress: character.stress,
		morale: clampMorale(character.morale),
		moraleAxes: normalizeMoraleAxes(character.moraleAxes),
		items: character.items,
		weapons: character.weapons,
		armors: character.armors,
		coreRebuild: character.coreRebuild === 1 ? 1 : undefined,
	};
}

/** Play edits win when they differ from the sheet snapshot they were based on. */
export function threeWayMerge(sheet, local, base): Character {
  if (!local || !base) return sheet;
  const next = { ...sheet };
  const keys = [
    "name", "bio", "tags", "occupation", "affiliation", "origin", "traits",
    "hp", "energy", "stress", "leadership", "knowledge", "morale", "moraleAxes", "gmChecks", "armor", "jump", "initiative",
    "items", "weapons", "armors", "attributes", "specialties", "weakness",
    "parts", "partMarks", "hpFigure", "figureFace", "dollTalk", "dollDance", "dollLook", "downtime", "stressBreaks", "stressTemp",
    "nameBlood", "portrait", "pools",
  ];
  for (const key of keys) {
    const localJson = JSON.stringify(local[key] ?? null);
    const baseJson = JSON.stringify(base[key] ?? null);
    const sheetJson = JSON.stringify(sheet[key] ?? null);
    if (localJson !== baseJson && localJson !== sheetJson) next[key] = local[key];
  }
  return next;
}
