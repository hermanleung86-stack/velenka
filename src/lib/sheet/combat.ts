import type { Weapon } from "./types.ts";
import { applyHpDamage, partMaxFromBody, totalHpFromBody, type PartKey } from "./hp-rules.ts";
import {
  gearTemps,
  jamCeiling,
  livePartAp,
  qualityMaxDurability,
  weaponById,
  type GearLoadout,
  type HeldWeapon,
} from "./gear.ts";
import {
  attackGrade,
  checkTotal,
  dodgeGrade,
  keptDie,
  opposedSources,
  type ModLine,
} from "./checks.ts";

export const HIT_CHANCE = { head: 0.05, torso: 0.4, hand: 0.15, foot: 0.125 } as const;
export const CALLED_SHOT = { head: -5, torso: 0, hand: -2, foot: -2 } as const;

export type Cover = "none" | "partial" | "heavy" | "full";
export type DefenseChoice = "dodge" | "block";
export type GearActionKind = "swap" | "small-shield" | "medium-shield" | "large-shield";

export type TurnBudget = { main: boolean; bonus: boolean; movement: boolean; reaction: boolean };

export type DyingState = {
  active: boolean;
  stable: boolean;
  dead: boolean;
  successes: number;
  failures: number;
};

export type TestFighter = {
  name: string;
  baseBody: number;
  dodgeSkill: number;
  enduranceSkill: number;
  hp: { current: number; max: number };
  parts: ReturnType<typeof partMaxFromBody>;
  energy: { current: number; max: number };
  stress: { current: number; max: number };
  gear: GearLoadout | null;
  legacyWeapons: Weapon[];
  turn: TurnBudget;
  dying: DyingState;
  trauma: string[];
  applied: Record<string, true>;
};

export function freshTurn(): TurnBudget {
  return { main: false, bonus: false, movement: false, reaction: false };
}

export function emptyDying(): DyingState {
  return { active: false, stable: false, dead: false, successes: 0, failures: 0 };
}

export function testFighter(): TestFighter {
  const body = 5;
  return {
    name: "測試員",
    baseBody: body,
    dodgeSkill: 3,
    enduranceSkill: 2,
    hp: { current: totalHpFromBody(body), max: totalHpFromBody(body) },
    parts: partMaxFromBody(body),
    energy: { current: 7, max: 7 },
    stress: { current: 1, max: 5 },
    gear: {
      model: "v6-playtest",
      inCombat: true,
      armor: {
        ap: 6,
        quality: "standard",
        durability: 10,
        groups: { head: 1, torso: 2, hands: 2, feet: 1 },
        equipped: true,
        ownership: "personal",
        hold: "allowed",
        carry: "allowed",
        use: "allowed",
      },
      shield: {
        size: "medium",
        durability: 4,
        equipped: true,
        ownership: "personal",
        hold: "allowed",
        carry: "allowed",
        use: "unset",
      },
      hands: [
        {
          id: "held",
          templateId: "dagger",
          quality: "standard",
          durability: 10,
          ownership: "personal",
          hold: "allowed",
          carry: "allowed",
          use: "allowed",
        },
      ],
      pack: [],
    },
    legacyWeapons: [{ name: "舊槍", range: "近", damage: "1d8", maxDamage: "8", req: "", law: "" }],
    turn: freshTurn(),
    dying: emptyDying(),
    trauma: [],
    applied: {},
  };
}

export function beginTurn(turn: TurnBudget): TurnBudget {
  void turn;
  return { main: false, bonus: false, movement: false, reaction: false };
}

export function zoneSpan(zone: string) {
  const text = zone.trim();
  const range = text.match(/^(\d+)\s*-\s*(\d+)$/);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  if (/^\d+$/.test(text)) return { min: Number(text), max: Number(text) };
  return null;
}

export function calledModifier(part: PartKey) {
  if (part === "head") return CALLED_SHOT.head;
  if (part === "torso") return CALLED_SHOT.torso;
  if (part === "lhand" || part === "rhand") return CALLED_SHOT.hand;
  return CALLED_SHOT.foot;
}

export function rangePressure(input: {
  zone: string;
  kind: "unarmed" | "melee" | "ranged";
  distance: number;
  reachable: boolean;
  engaged: boolean;
}) {
  const span = zoneSpan(input.zone);
  const notes: string[] = [];
  if (!span) return { ok: false, disadvantage: 0, flat: 0, notes: ["武器距離無法讀取。"] };
  const distance = Math.max(0, Math.round(input.distance));
  if (input.kind !== "ranged" && distance > 0 && !input.reachable) {
    return { ok: false, disadvantage: 0, flat: 0, notes: ["近戰必須實際可觸及。"] };
  }
  if (distance >= span.max + 2) return { ok: false, disadvantage: 0, flat: 0, notes: ["超出有效距離 2 Zone 或以上，不能攻擊。"] };
  let disadvantage = 0;
  let flat = 0;
  if (distance === span.max + 1) {
    disadvantage += 1;
    notes.push("超出有效距離 1 Zone：劣勢");
  }
  if (distance < span.min) notes.push("低於最短有效距離。這條尚未確認，這次不加成，也不擋攻擊。");
  if (input.kind === "ranged" && input.engaged) {
    if (distance === 0) {
      disadvantage += 1;
      notes.push("被近身糾纏，射擊同 Zone：劣勢");
    } else {
      flat -= 2;
      notes.push("被近身糾纏，射擊其他 Zone：−2");
    }
  }
  return { ok: true, disadvantage, flat, notes };
}

export function coverPressure(cover: Cover) {
  if (cover === "full") return { ok: false, flat: 0, note: "完全掩體，不能直接攻擊。" };
  if (cover === "partial") return { ok: true, flat: -2, note: "部分掩體：−2" };
  if (cover === "heavy") return { ok: true, flat: -4, note: "大部分掩體：−4" };
  return { ok: true, flat: 0, note: "" };
}

function cloneGear(gear: GearLoadout | null): GearLoadout | null {
  return gear ? structuredClone(gear) : null;
}

function weaponDurabilityMax(row: HeldWeapon) {
  return qualityMaxDurability(row.quality);
}

export type SwingInput = { die: number; otherDie?: number; part: PartKey; called: boolean };

export type FightInput = {
  id: string;
  side: "player-attack" | "incoming";
  defense: DefenseChoice;
  weaponId: string;
  offhandId?: string;
  dualWield: boolean;
  distance: number;
  reachable: boolean;
  engaged: boolean;
  cover: Cover;
  advantage: number;
  disadvantage: number;
  attribute: number;
  origin: number;
  trainings: number[];
  skillAttr: "body" | "dex" | "other";
  dc: number;
  swings: SwingInput[];
  /** GM situational modifiers. Empty for every existing caller. */
  extra?: ModLine[];
  fighter: TestFighter;
  target: { hp: { current: number; max: number }; parts: TestFighter["parts"]; armor: TestFighter["gear"] };
};

export type StrikeLine = {
  weapon: string;
  part: PartKey;
  called: boolean;
  die: number | null;
  total: number | null;
  lines: ModLine[];
  grade: string;
  connected: boolean;
  raw: number;
  shield: number;
  ap: number;
  pierce: number;
  effectiveAp: number;
  actual: number;
};

export type FightPreview = {
  id: string;
  ok: boolean;
  note: string;
  lines: ModLine[];
  grades: string[];
  strikes: StrikeLine[];
  beforeHp: number;
  afterHp: number;
  beforeParts: TestFighter["parts"];
  afterParts: TestFighter["parts"];
  gear: GearLoadout | null;
  targetGear: GearLoadout | null;
  turn: TurnBudget;
  dying: DyingState;
  trauma: string[];
  disabled: PartKey[];
  jam: string[];
  durabilityNote: string;
  weaponWear: string;
  hp: { current: number; max: number };
  parts: TestFighter["parts"];
  targetHp: { current: number; max: number };
  targetParts: TestFighter["parts"];
};

function burdenLines(gear: GearLoadout | null, skillAttr: FightInput["skillAttr"], ignore: boolean): ModLine[] {
  if (ignore || !gear || (skillAttr !== "body" && skillAttr !== "dex")) return [];
  const temps = gearTemps(gear);
  const value = skillAttr === "body" ? temps.body : temps.dex;
  if (!value) return [];
  return [{ source: skillAttr === "body" ? "護甲／盾：體術" : "護甲／盾：靈巧", value }];
}

function canBlock(gear: GearLoadout | null, turn: TurnBudget) {
  if (turn.reaction) return "這個輪次的 Reaction 已經用過。";
  if (!gear?.shield?.equipped) return "沒有持盾，不能 Block。";
  if (gear.shield.durability <= 0) return "盾牌耐久是 0，不能 Block。";
  return "";
}

function bumpDying(dying: DyingState, hpAfter: number, actual: number): DyingState {
  if (dying.dead) return dying;
  if (actual > 0 && dying.stable) return { active: true, stable: false, dead: false, successes: 0, failures: 1 };
  if (actual > 0 && dying.active) {
    const failures = dying.failures + 1;
    return { ...dying, failures, stable: false, dead: failures >= 3 };
  }
  if (hpAfter <= 0 && !dying.active) return { active: true, stable: false, dead: false, successes: 0, failures: 0 };
  return dying;
}

export function stableCheck(die: number, endurance: number, dc = 15) {
  const rolled = checkTotal({ die, attribute: 0, origin: 0, trainings: [], conditions: [], situation: [{ source: "耐力／承受", value: endurance }] });
  const success = rolled.total >= dc;
  return { ...rolled, success, dc };
}

/** Player initiative is the entered die plus 閃避／反應. NPC initiative stays a fixed number. */
export function initiativeTotal(die: number, dodgeSkill: number) {
  return checkTotal({
    die,
    attribute: 0,
    origin: 0,
    trainings: [],
    conditions: [],
    situation: [{ source: "閃避／反應", value: dodgeSkill }],
  });
}

export function applyDyingRoll(dying: DyingState, success: boolean): DyingState {
  if (!dying.active || dying.dead || dying.stable) return dying;
  const next = {
    ...dying,
    successes: dying.successes + (success ? 1 : 0),
    failures: dying.failures + (success ? 0 : 1),
  };
  if (next.successes >= 3) return { ...next, active: false, stable: true };
  if (next.failures >= 3) return { ...next, dead: true, stable: false };
  return next;
}

export function previewFight(input: FightInput): FightPreview {
  const fighter = input.fighter;
  const beforeHp = input.side === "incoming" ? fighter.hp.current : input.target.hp.current;
  const beforeParts = input.side === "incoming" ? { ...fighter.parts } : { ...input.target.parts };
  const blank: FightPreview = {
    id: input.id,
    ok: false,
    note: "",
    lines: [],
    grades: [],
    strikes: [],
    beforeHp,
    afterHp: beforeHp,
    beforeParts,
    afterParts: beforeParts,
    gear: cloneGear(input.side === "incoming" ? fighter.gear : input.target.armor),
    targetGear: cloneGear(input.target.armor),
    turn: { ...fighter.turn },
    dying: { ...fighter.dying },
    trauma: [],
    disabled: [],
    jam: [],
    durabilityNote: "故障和這次耐久扣減誰先，尚未確認，所以不排自動順序。",
    weaponWear: "",
    hp: { ...fighter.hp },
    parts: { ...fighter.parts },
    targetHp: { ...input.target.hp },
    targetParts: { ...input.target.parts },
  };
  if (fighter.dying.dead) return { ...blank, note: "已經死亡。資料還在，不能再行動。" };
  if (input.side === "player-attack" && fighter.dying.active && !fighter.dying.stable) return { ...blank, note: "瀕死中，不能正常行動。" };
  if (input.side === "player-attack" && fighter.turn.main) return { ...blank, note: "這個 Main 已經用過。" };
  const primary = weaponById(input.weaponId);
  if (!primary) return { ...blank, note: "沒有這把武器。" };
  const offhand = input.dualWield ? weaponById(input.offhandId ?? "") : null;
  if (input.dualWield) {
    if (!offhand || primary.hands !== 1 || offhand.hands !== 1 || primary.attacks !== 1 || offhand.attacks !== 1 || primary.kind === "unarmed") {
      return { ...blank, note: "雙持只接受兩件原本只攻擊一次的單手武器。多次攻擊武器不能雙持。" };
    }
  }
  const expected = input.dualWield ? 2 : primary.attacks;
  if (input.swings.length !== expected) return { ...blank, note: `需要 ${expected} 次骰值，目前是 ${input.swings.length}。` };
  const range = rangePressure({
    zone: primary.zone,
    kind: primary.kind,
    distance: input.distance,
    reachable: input.reachable,
    engaged: input.engaged,
  });
  if (!range.ok) return { ...blank, note: range.notes.join(" ") };
  const cover = coverPressure(input.cover);
  if (!cover.ok) return { ...blank, note: cover.note };
  if (input.side === "incoming" && input.defense === "block") {
    const blocked = canBlock(fighter.gear, fighter.turn);
    if (blocked) return { ...blank, note: blocked };
  }
  if (input.side === "incoming" && input.defense !== "dodge" && input.defense !== "block") {
    return { ...blank, note: "Dodge 和 Block 要先選一個。" };
  }

  const defenderGear = input.side === "incoming" ? cloneGear(fighter.gear) : cloneGear(input.target.armor);
  const attackerGear = input.side === "player-attack" ? cloneGear(fighter.gear) : null;
  let hp = input.side === "incoming" ? { ...fighter.hp } : { ...input.target.hp };
  let parts = input.side === "incoming" ? { ...fighter.parts } : { ...input.target.parts };
  const trauma: string[] = [];
  const grades: string[] = [];
  const jam: string[] = [];
  const strikes: StrikeLine[] = [];
  let dying = { ...fighter.dying };
  let meleeHits = 0;
  const dualPenalty = input.dualWield ? 1 : 0;
  const opposed = opposedSources(input.advantage, input.disadvantage + range.disadvantage + dualPenalty);

  for (let index = 0; index < input.swings.length; index += 1) {
    const swing = input.swings[index]!;
    const template = input.dualWield && index === 1 && offhand ? offhand : primary;
    if (opposed.mode !== "normal" && swing.otherDie == null) return { ...blank, note: "優勢或劣勢要兩粒骰。App 不代擲。" };
    const die = keptDie(opposed.mode, swing.die, swing.otherDie);
    if (die == null) return { ...blank, note: "骰值要是 1 到 20。App 不代擲。" };
    const situation: ModLine[] = [...(input.extra ?? [])];
    if (range.flat) situation.push({ source: "距離", value: range.flat });
    if (cover.flat) situation.push({ source: "掩體", value: cover.flat });
    if (swing.called) situation.push({ source: "指定部位", value: calledModifier(swing.part) });
    const burden = burdenLines(input.side === "player-attack" ? fighter.gear : defenderGear, input.skillAttr, false);
    const rolled = checkTotal({
      die,
      attribute: input.attribute,
      origin: input.origin,
      trainings: input.trainings,
      conditions: burden,
      situation,
    });
    const held = attackerGear?.hands.find((row) => row.templateId === template.id);
    const ceiling = held ? jamCeiling(held.quality, held.durability, weaponDurabilityMax(held)) : null;
    if (ceiling && die <= ceiling) jam.push(`${template.name} 的自然骰 ${die} 落在故障範圍。先後未確認，這次不因此取消結算。`);
    let connected = false;
    let dealt = emptyStrike(template.damage, template.pierce);
    if (input.side === "player-attack") {
      const grade = attackGrade(die, rolled.total, input.dc);
      grades.push(`${template.name}：${rolled.lines.map((row) => `${row.source} ${row.value}`).join("、")}。${grade.label}`);
      connected = grade.hit;
      if (connected) dealt = strike(template.damage + grade.bonus, template.pierce, swing.part, defenderGear, hp, parts);
    } else if (input.defense === "block") {
      grades.push(`${template.name}：改以 Block，不擲閃避。`);
      connected = true;
      dealt = strike(template.damage, template.pierce, swing.part, defenderGear, hp, parts, true);
    } else {
      const grade = dodgeGrade(die, rolled.total, input.dc);
      grades.push(`${template.name}：${rolled.lines.map((row) => `${row.source} ${row.value}`).join("、")}。${grade.label}`);
      connected = !grade.dodged;
      if (connected) dealt = strike(template.damage + grade.bonus, template.pierce, swing.part, defenderGear, hp, parts);
    }
    if (connected) {
      hp = dealt.hp;
      parts = dealt.parts;
      trauma.push(...dealt.trauma);
      if (input.side === "incoming") dying = bumpDying(dying, hp.current, dealt.actual);
      if (template.kind === "melee") meleeHits += 1;
    }
    const blocking = input.side === "incoming" && input.defense === "block";
    strikes.push({
      weapon: template.name,
      part: swing.part,
      called: swing.called,
      die: blocking ? null : die,
      total: blocking ? null : rolled.total,
      lines: blocking ? [] : rolled.lines,
      grade: grades[grades.length - 1] ?? "",
      connected,
      raw: dealt.raw,
      shield: dealt.shield,
      ap: connected ? dealt.ap : livePartAp(defenderGear?.armor, swing.part),
      pierce: template.pierce,
      effectiveAp: connected ? dealt.effectiveAp : Math.max(0, livePartAp(defenderGear?.armor, swing.part) - Math.max(0, template.pierce)),
      actual: dealt.actual,
    });
  }

  let weaponWear = "這次沒有自動扣武器耐久。";
  if (input.dualWield) weaponWear = "雙持的耐久不自動扣，留給 GM 手動。";
  else if (input.side === "player-attack" && attackerGear) {
    if (primary.kind === "unarmed") weaponWear = "徒手沒有耐久。";
    else if (primary.kind === "ranged") weaponWear = "遠程武器這次 Main 扣 1 耐久，包含未命中和連射。";
    else weaponWear = `近戰成功擊中 ${meleeHits} 次，每次扣 1 耐久，包括完全被護甲抵消。`;
    wearWeapon(attackerGear, primary, primary.kind === "ranged" ? 1 : meleeHits);
  }
  const turn = input.side === "player-attack"
    ? { ...fighter.turn, main: true }
    : { ...fighter.turn, reaction: input.defense === "block" ? true : fighter.turn.reaction };
  const disabled = (["head", "torso", "lhand", "rhand", "lfoot", "rfoot"] as PartKey[]).filter((id) => parts[id] <= 0);
  const lines: ModLine[] = [
    { source: "優勢來源", value: opposed.advantage },
    { source: "劣勢來源", value: opposed.disadvantage },
    { source: "抵消", value: opposed.cancelled },
  ];
  return {
    ...blank,
    ok: true,
    note: input.dualWield ? "雙持的兩次攻擊都帶劣勢。兩把武器的耐久由 GM 手動處理。" : "結算只是預覽。同一筆確認只會扣一次。",
    lines,
    grades,
    strikes,
    afterHp: hp.current,
    afterParts: parts,
    gear: input.side === "incoming" ? defenderGear : attackerGear,
    targetGear: input.side === "player-attack" ? defenderGear : cloneGear(input.target.armor),
    turn,
    dying: input.side === "incoming" ? dying : fighter.dying,
    trauma,
    disabled,
    jam,
    weaponWear,
    hp: input.side === "incoming" ? hp : fighter.hp,
    parts: input.side === "incoming" ? parts : fighter.parts,
    targetHp: input.side === "player-attack" ? hp : input.target.hp,
    targetParts: input.side === "player-attack" ? parts : input.target.parts,
  };
}

function emptyStrike(raw: number, pierce: number) {
  return {
    hp: { current: 0, max: 0 },
    parts: partMaxFromBody(0),
    trauma: [] as string[],
    actual: 0,
    raw: Math.max(0, Math.round(raw)),
    shield: 0,
    ap: 0,
    pierce: Math.max(0, Math.round(pierce)),
    effectiveAp: 0,
  };
}

function wearWeapon(gear: GearLoadout, template: NonNullable<ReturnType<typeof weaponById>>, hits: number) {
  const row = gear.hands.find((item) => item.templateId === template.id);
  if (!row || template.kind === "unarmed" || hits <= 0) return;
  const max = weaponDurabilityMax(row);
  if (max == null) return;
  row.durability = Math.max(0, row.durability - hits);
}

function strike(
  damage: number,
  pierce: number,
  part: PartKey,
  gear: GearLoadout | null,
  hp: { current: number; max: number },
  parts: TestFighter["parts"],
  block = false,
) {
  const raw = Math.max(0, Math.round(damage));
  let left = raw;
  let shield = 0;
  const trauma: string[] = [];
  if (block && gear?.shield?.equipped) {
    shield = Math.min(Math.max(0, gear.shield.durability), left);
    gear.shield.durability -= shield;
    left -= shield;
  }
  const ap = livePartAp(gear?.armor, part);
  const pierceValue = Math.max(0, Math.round(pierce));
  const effectiveAp = Math.max(0, ap - pierceValue);
  if (left <= 0) return { hp, parts, trauma, actual: 0, raw, shield, ap, pierce: pierceValue, effectiveAp };
  const beforePart = Math.max(0, parts[part]);
  const actual = Math.max(0, left - effectiveAp);
  if (gear?.armor?.equipped && effectiveAp > 0 && left > 0) gear.armor.durability = Math.max(0, gear.armor.durability - 1);
  const dealt = applyHpDamage(hp, parts, part, actual);
  if (actual - beforePart >= 3) trauma.push(`${part} 實際傷害比命中前剩餘至少多 3。這是重創提示，不自動扣額外 HP，也不套用未確認懲罰。`);
  return { hp: dealt.hp, parts: dealt.parts, trauma, actual, raw, shield, ap, pierce: pierceValue, effectiveAp };
}

/** Sheet recording uses the same strike. No dice, no target, no turn budget. */
export function recordedHarm(input: {
  damage: number;
  pierce: number;
  part: PartKey;
  block: boolean;
  hp: { current: number; max: number };
  parts: TestFighter["parts"];
  gear: GearLoadout | null;
}) {
  const gear = input.gear ? structuredClone(input.gear) : null;
  const hp = { current: input.hp.current, max: input.hp.max };
  const parts = { ...input.parts };
  if (!Number.isFinite(input.damage) || input.damage < 1) {
    return { ok: false as const, note: "傷害至少是 1。", hp, parts, gear, raw: 0, shield: 0, ap: 0, pierce: 0, effectiveAp: 0, actual: 0 };
  }
  if (input.block) {
    if (!gear?.shield?.equipped) {
      return { ok: false as const, note: "沒有持盾，不能 Block。", hp, parts, gear, raw: 0, shield: 0, ap: 0, pierce: 0, effectiveAp: 0, actual: 0 };
    }
    if (gear.shield.durability <= 0) {
      return { ok: false as const, note: "盾牌耐久是 0，不能 Block。", hp, parts, gear, raw: 0, shield: 0, ap: 0, pierce: 0, effectiveAp: 0, actual: 0 };
    }
  }
  const dealt = strike(input.damage, input.pierce, input.part, gear, hp, parts, input.block);
  return {
    ok: true as const,
    note: "",
    hp: dealt.hp,
    parts: dealt.parts,
    gear,
    raw: dealt.raw,
    shield: dealt.shield,
    ap: dealt.ap,
    pierce: dealt.pierce,
    effectiveAp: dealt.effectiveAp,
    actual: dealt.actual,
  };
}

export function commitFight(fighter: TestFighter, preview: FightPreview) {
  if (!preview.ok || fighter.applied[preview.id]) {
    return { fighter, targetHp: preview.targetHp, targetParts: preview.targetParts, targetGear: preview.targetGear, applied: false };
  }
  return {
    fighter: {
      ...fighter,
      hp: preview.hp,
      parts: preview.parts,
      gear: preview.gear ?? fighter.gear,
      turn: preview.turn,
      dying: preview.dying,
      trauma: [...fighter.trauma, ...preview.trauma],
      energy: fighter.energy,
      stress: fighter.stress,
      legacyWeapons: fighter.legacyWeapons,
      applied: { ...fighter.applied, [preview.id]: true } as Record<string, true>,
    },
    targetHp: preview.targetHp,
    targetParts: preview.targetParts,
    targetGear: preview.targetGear,
    applied: true,
  };
}

export function commitDyingRoll(fighter: TestFighter, id: string, success: boolean) {
  if (fighter.applied[id]) return { fighter, applied: false };
  return {
    fighter: {
      ...fighter,
      dying: applyDyingRoll(fighter.dying, success),
      energy: fighter.energy,
      stress: fighter.stress,
      applied: { ...fighter.applied, [id]: true } as Record<string, true>,
    },
    applied: true,
  };
}

export function spendMovement(turn: TurnBudget) {
  if (turn.movement) return { turn, ok: false, note: "基本移動只有 1 Zone。靈巧不會直接增加移動。" };
  return { turn: { ...turn, movement: true }, ok: true, note: "移動 1 Zone。" };
}

export function gearAction(turn: TurnBudget, kind: GearActionKind) {
  if (kind === "large-shield") {
    if (turn.main) return { turn, ok: false, note: "大盾裝卸要用 Main，這個 Main 已經用過。" };
    return { turn: { ...turn, main: true }, ok: true, note: "大盾裝卸用掉 Main。" };
  }
  if (turn.bonus) return { turn, ok: false, note: "Bonus 已經用過。" };
  return { turn: { ...turn, bonus: true }, ok: true, note: kind === "swap" ? "切換武器用掉 Bonus。" : "小盾或中盾裝卸用掉 Bonus。" };
}
