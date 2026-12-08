import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { STANDARD_DCS, CHECK_BAND_LABEL, nonCombatBand, type ModLine } from "@/lib/sheet/checks";
import {
  HIT_CHANCE,
  CALLED_SHOT,
  beginTurn,
  commitDyingRoll,
  commitFight,
  coverPressure,
  gearAction,
  initiativeTotal,
  previewFight,
  spendMovement,
  stableCheck,
  testFighter,
  type Cover,
  type DefenseChoice,
  type FightInput,
  type FightPreview,
  type TestFighter,
} from "@/lib/sheet/combat";
import { WEAPONS, weaponById, type GearLoadout } from "@/lib/sheet/gear";
import type { PartKey } from "@/lib/sheet/hp-rules";

const PARTS: { id: PartKey; label: string }[] = [
  { id: "head", label: "頭" },
  { id: "torso", label: "軀幹" },
  { id: "lhand", label: "左手" },
  { id: "rhand", label: "右手" },
  { id: "lfoot", label: "左腳" },
  { id: "rfoot", label: "右腳" },
];

const PART_LABEL = Object.fromEntries(PARTS.map((row) => [row.id, row.label])) as Record<PartKey, string>;

function testDummy(): TestFighter {
  const row = testFighter();
  row.name = "木樁";
  if (row.gear?.armor) {
    row.gear = {
      ...row.gear,
      shield: null,
      armor: { ...row.gear.armor, groups: { head: 0, torso: 4, hands: 0, feet: 0 } },
    };
  }
  return row;
}

function flag(used: boolean) {
  return used ? "已用" : "未用";
}

function gearLines(gear: GearLoadout | null) {
  if (!gear) return ["沒有新裝備模型"];
  const lines = [
    gear.armor ? `護甲 AP${gear.armor.ap} 耐久 ${gear.armor.durability}${gear.armor.equipped ? "" : "（未穿）"}` : "沒有護甲",
    gear.shield ? `${gear.shield.size === "small" ? "小盾" : gear.shield.size === "medium" ? "中盾" : "大盾"} 耐久 ${gear.shield.durability}${gear.shield.equipped ? "" : "（未持）"}` : "沒有盾",
  ];
  for (const hand of gear.hands) {
    const name = weaponById(hand.templateId)?.name ?? hand.templateId;
    lines.push(`${name} 耐久 ${hand.durability}`);
  }
  return lines;
}

export function CombatDesk() {
  const seq = useRef(1);
  const seen = useRef<Record<string, true>>({});
  const [fighter, setFighter] = useState(testFighter);
  const [dummy, setDummy] = useState(testDummy);
  const [notice, setNotice] = useState("這頁只有測試員和木樁。確認只改這一頁的記憶，不寫正式角色。");
  const [side, setSide] = useState<FightInput["side"]>("player-attack");
  const [defense, setDefense] = useState<DefenseChoice>("dodge");
  const [weaponId, setWeaponId] = useState("dagger");
  const [offhandId, setOffhandId] = useState("utility-knife");
  const [dualWield, setDualWield] = useState(false);
  const [distance, setDistance] = useState(0);
  const [reachable, setReachable] = useState(true);
  const [engaged, setEngaged] = useState(false);
  const [cover, setCover] = useState<Cover>("none");
  const [advantage, setAdvantage] = useState(0);
  const [experience, setExperience] = useState(false);
  const [disadvantage, setDisadvantage] = useState(0);
  const [attribute, setAttribute] = useState(4);
  const [origin, setOrigin] = useState(0);
  const [trainingHigh, setTrainingHigh] = useState(3);
  const [trainingLow, setTrainingLow] = useState(1);
  const [skillAttr, setSkillAttr] = useState<FightInput["skillAttr"]>("body");
  const [dc, setDc] = useState(10);
  const [swings, setSwings] = useState(() => PARTS.slice(0, 3).map(() => ({ die: "12", other: "", part: "torso" as PartKey, called: false })));
  const [playerDie, setPlayerDie] = useState("10");
  const [npcInit, setNpcInit] = useState("12");
  const [initNote, setInitNote] = useState("先攻還沒記入。App 不代擲。");
  const [dyingDie, setDyingDie] = useState("12");
  const [dyingPreview, setDyingPreview] = useState<ReturnType<typeof stableCheck> | null>(null);
  const [shown, setShown] = useState<{
    preview: FightPreview;
    side: FightInput["side"];
    defense: DefenseChoice;
    fighterGear: GearLoadout | null;
    dummyGear: GearLoadout | null;
  } | null>(null);
  const [checkTotalValue, setCheckTotalValue] = useState("15");
  const [checkDc, setCheckDc] = useState(15);

  const weapon = weaponById(weaponId);
  const attacks = dualWield ? 2 : weapon?.attacks ?? 1;
  const oneHand = WEAPONS.filter((row) => row.hands === 1 && row.attacks === 1 && row.kind !== "unarmed");
  const previewCard = shown?.preview ?? null;

  function patchSwing(index: number, patch: Partial<(typeof swings)[number]>) {
    setSwings((rows) => rows.map((row, cursor) => (cursor === index ? { ...row, ...patch } : row)));
  }

  function build(id: string): FightInput {
    const hands = fighter.gear?.hands[0]
      ? [
          { ...fighter.gear.hands[0], templateId: weaponId },
          ...(dualWield ? [{ ...fighter.gear.hands[0], id: "off", templateId: offhandId }] : []),
        ]
      : fighter.gear?.hands ?? [];
    const armed = fighter.gear ? { ...fighter, gear: { ...fighter.gear, hands } } : fighter;
    return {
      id,
      side,
      defense,
      weaponId,
      offhandId,
      dualWield,
      distance,
      reachable,
      engaged,
      cover,
      advantage: advantage + (experience ? 1 : 0),
      disadvantage,
      attribute,
      origin,
      trainings: [trainingHigh, trainingLow],
      skillAttr,
      dc,
      swings: swings.slice(0, attacks).map((row) => ({
        die: Number(row.die),
        otherDie: row.other.trim() === "" ? undefined : Number(row.other),
        part: row.part,
        called: row.called,
      })),
      fighter: armed,
      target: { hp: dummy.hp, parts: dummy.parts, armor: dummy.gear },
    };
  }

  function preview() {
    const id = `test-${seq.current++}`;
    const next = previewFight(build(id));
    setShown({
      preview: next,
      side,
      defense,
      fighterGear: fighter.gear ? structuredClone(fighter.gear) : null,
      dummyGear: dummy.gear ? structuredClone(dummy.gear) : null,
    });
    setNotice(next.ok ? "預覽好了。按確認才會改測試資料。" : next.note);
  }

  function confirm() {
    if (!shown?.preview.ok) return;
    if (seen.current[shown.preview.id] || fighter.applied[shown.preview.id]) {
      setNotice("這一筆已經確認過，不會再扣 HP、耐久或 Reaction。");
      return;
    }
    seen.current[shown.preview.id] = true;
    const result = commitFight(fighter, shown.preview);
    if (!result.applied) {
      setNotice("這一筆已經確認過，不會再扣 HP、耐久或 Reaction。");
      return;
    }
    setFighter(result.fighter);
    setDummy((row) => ({
      ...row,
      hp: result.targetHp,
      parts: result.targetParts,
      gear: result.targetGear ?? row.gear,
    }));
    setNotice("已寫進這個頁面。正式角色、Energy 公式和精神壓力公式都沒有動。");
  }

  function useTurn(next: { turn: TestFighter["turn"]; ok: boolean; note: string }) {
    if (next.ok) setFighter((row) => ({ ...row, turn: next.turn }));
    setNotice(next.note);
  }

  function previewDying() {
    const die = Number(dyingDie);
    if (!Number.isInteger(die) || die < 1 || die > 20) {
      setNotice("瀕死檢定要填 1 到 20。App 不代擲。");
      return;
    }
    setDyingPreview(stableCheck(die, fighter.enduranceSkill));
  }

  function confirmDying() {
    if (!dyingPreview) return;
    const id = `dying-${dyingPreview.total}-${dyingPreview.success ? "ok" : "fail"}-${fighter.dying.successes}-${fighter.dying.failures}`;
    if (seen.current[id] || fighter.applied[id]) {
      setNotice("這次瀕死檢定已經記過。");
      return;
    }
    seen.current[id] = true;
    const result = commitDyingRoll(fighter, id, dyingPreview.success);
    setFighter(result.fighter);
    setDyingPreview(null);
    setNotice(result.applied ? "瀕死檢定已記一次。自然 1 和自然 20 不多算成功或失敗。" : "這次沒有寫入。");
  }

  const band = nonCombatBand(Number(checkTotalValue) || 0, checkDc);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <p className="kicker">Batch 3 · Playtest Baseline</p>
      <h1 className="mt-1 font-serif text-3xl leading-tight">戰鬥結算預覽</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{notice}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        重整會回到測試初值，所以不會把同一筆再扣一次。舊武器欄的 {fighter.legacyWeapons[0]?.damage} 只留著對照，不參與這次固定傷害。
        Energy {fighter.energy.current}/{fighter.energy.max}、壓力 {fighter.stress.current}/{fighter.stress.max} 原樣顯示，不重算。
      </p>
      <p className="mt-2 text-sm">
        <Link to="/dev/gear" className="underline">裝備試算</Link>
        <span className="mx-2 text-muted">·</span>
        <Link to="/dev/hp-migrate" className="underline">HP 遷移預覽</Link>
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <FighterCard title="測試員" row={fighter} />
        <FighterCard title="木樁" row={dummy} />
      </div>

      <section className="mt-6">
        <h2 className="font-serif text-xl">先攻</h2>
        <p className="mt-2 text-sm text-muted">玩家是骰值加上閃避／反應。NPC 填固定先攻。這裡不擲骰。</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="玩家 D20" value={playerDie} onChange={setPlayerDie} />
          <Field label="閃避／反應" value={String(fighter.dodgeSkill)} onChange={(value) => setFighter({ ...fighter, dodgeSkill: Number(value) || 0 })} />
          <Field label="NPC 固定" value={npcInit} onChange={setNpcInit} />
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => {
            const die = Number(playerDie);
            if (!Number.isInteger(die) || die < 1 || die > 20) {
              setInitNote("骰值要是 1 到 20。App 不代擲。");
              return;
            }
            const rolled = initiativeTotal(die, fighter.dodgeSkill);
            setInitNote(`測試員 ${rolled.lines.map((row) => `${row.source} ${row.value}`).join(" + ")} = ${rolled.total}。木樁固定 ${Number(npcInit) || 0}。`);
          }}>
            記入先攻
          </button>
        </div>
        <p className="mt-2 text-sm">{initNote}</p>
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">行動</h2>
        <p className="mt-2 text-sm">Main {flag(fighter.turn.main)} · Bonus {flag(fighter.turn.bonus)} · 移動 {flag(fighter.turn.movement)} · Reaction {flag(fighter.turn.reaction)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" onClick={() => useTurn({ turn: beginTurn(fighter.turn), ok: true, note: "自己的回合開始。Reaction 恢復。基本移動仍是 1 Zone。" })}>回合開始</button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => useTurn(spendMovement(fighter.turn))}>移動 1 Zone</button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => useTurn(gearAction(fighter.turn, "swap"))}>切換武器</button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => useTurn(gearAction(fighter.turn, "small-shield"))}>小盾或中盾</button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => useTurn(gearAction(fighter.turn, "large-shield"))}>大盾</button>
        </div>
        <p className="mt-2 text-sm text-muted">沒有緊急閃避、近戰命中 +1、常規換彈，也沒有通用免費機會攻擊。既有術式行動沒有改。</p>
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">這一擊</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="block text-sm">
            誰出手
            <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={side} onChange={(event) => setSide(event.target.value as FightInput["side"])}>
              <option value="player-attack">測試員攻擊木樁</option>
              <option value="incoming">木樁攻擊測試員</option>
            </select>
          </label>
          <label className="block text-sm">
            被打時先選
            <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={defense} onChange={(event) => setDefense(event.target.value as DefenseChoice)} disabled={side !== "incoming"}>
              <option value="dodge">Dodge，不耗 Reaction</option>
              <option value="block">Block，耗 1 Reaction，不擲骰</option>
            </select>
          </label>
          <label className="block text-sm">
            武器
            <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={weaponId} onChange={(event) => setWeaponId(event.target.value)}>
              {WEAPONS.map((row) => (
                <option key={row.id} value={row.id}>{row.name} · 傷 {row.damage} · 破甲 {row.pierce} · {row.attacks} 次 · {row.zone}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            雙持副手
            <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={offhandId} onChange={(event) => setOffhandId(event.target.value)} disabled={!dualWield}>
              {oneHand.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={dualWield} onChange={(event) => setDualWield(event.target.checked)} />
          雙持。一個 Main、兩次攻擊，兩次都劣勢。也可以不勾，改為單手正常攻擊。
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label="距離 Zone" value={String(distance)} onChange={(value) => setDistance(Number(value) || 0)} />
          <label className="block text-sm">
            掩體
            <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={cover} onChange={(event) => setCover(event.target.value as Cover)}>
              <option value="none">無</option>
              <option value="partial">部分 −2</option>
              <option value="heavy">大部分 −4</option>
              <option value="full">完全，不能打</option>
            </select>
          </label>
          <Field label="屬性" value={String(attribute)} onChange={(value) => setAttribute(Number(value) || 0)} />
          <Field label="Origin" value={String(origin)} onChange={(value) => setOrigin(Number(value) || 0)} />
          <Field label="Training" value={String(trainingHigh)} onChange={(value) => setTrainingHigh(Number(value) || 0)} />
          <Field label="較低 Training" value={String(trainingLow)} onChange={(value) => setTrainingLow(Number(value) || 0)} />
          <Field label="其他優勢" value={String(advantage)} onChange={(value) => setAdvantage(Math.max(0, Number(value) || 0))} />
          <Field label="其他劣勢" value={String(disadvantage)} onChange={(value) => setDisadvantage(Math.max(0, Number(value) || 0))} />
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={experience} onChange={(event) => setExperience(event.target.checked)} />Experience 只加一個優勢來源</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={reachable} onChange={(event) => setReachable(event.target.checked)} />近戰可觸及</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={engaged} onChange={(event) => setEngaged(event.target.checked)} />被近身糾纏</label>
          <label className="flex items-center gap-2">
            負擔用
            <select className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1" value={skillAttr} onChange={(event) => setSkillAttr(event.target.value as FightInput["skillAttr"])}>
              <option value="body">體術</option>
              <option value="dex">靈巧</option>
              <option value="other">其他，不吃護甲 Temp</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            DC
            <select className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1" value={dc} onChange={(event) => setDc(Number(event.target.value))}>
              {STANDARD_DCS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <p className="mt-3 text-sm text-muted">
          隨機命中由 GM 選部位，不改機率：頭 {HIT_CHANCE.head * 100}%、軀幹 {HIT_CHANCE.torso * 100}%、每隻手 {HIT_CHANCE.hand * 100}%、每隻腳 {HIT_CHANCE.foot * 100}%。
          指定：頭 {CALLED_SHOT.head}、軀幹 {CALLED_SHOT.torso}、手 {CALLED_SHOT.hand}、腳 {CALLED_SHOT.foot}。
          {weapon ? ` ${weapon.name} 要 ${attacks} 粒主骰。` : ""}
          {coverPressure(cover).note}
        </p>
        <div className="mt-3 space-y-2">
          {swings.slice(0, attacks).map((row, index) => (
            <div key={index} className="grid grid-cols-2 gap-2 rounded-[var(--radius-sm)] border border-border p-2 sm:grid-cols-4">
              <Field label={`第 ${index + 1} 粒`} value={row.die} onChange={(value) => patchSwing(index, { die: value })} />
              <Field label="另一粒" value={row.other} onChange={(value) => patchSwing(index, { other: value })} />
              <label className="block text-sm">
                部位
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={row.part} onChange={(event) => patchSwing(index, { part: event.target.value as PartKey })}>
                  {PARTS.map((part) => <option key={part.id} value={part.id}>{part.label}</option>)}
                </select>
              </label>
              <label className="mt-6 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={row.called} onChange={(event) => patchSwing(index, { called: event.target.checked })} />
                指定部位
              </label>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={preview}>預覽結算</button>
          <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg disabled:opacity-40" disabled={!previewCard?.ok} onClick={confirm}>確認寫入測試資料</button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => {
            setFighter(testFighter());
            setDummy(testDummy());
            setShown(null);
            setDyingPreview(null);
            seen.current = {};
            setNotice("測試資料已回到初值。正式角色沒有被讀寫。");
          }}>
            重置測試資料
          </button>
        </div>
      </section>

      {shown ? (
        <PreviewCard
          preview={shown.preview}
          beforeFighterGear={shown.fighterGear}
          beforeDummyGear={shown.dummyGear}
          side={shown.side}
          defense={shown.defense}
        />
      ) : null}

      <section className="mt-6">
        <h2 className="font-serif text-xl">瀕死</h2>
        <p className="mt-2 text-sm">
          {fighter.dying.dead ? "死亡。角色資料還在，沒有刪除。" : fighter.dying.stable ? "已穩定。" : fighter.dying.active ? `瀕死中。成功 ${fighter.dying.successes}，失敗 ${fighter.dying.failures}。` : "總 HP 還沒有到 0。"}
        </p>
        <p className="mt-1 text-sm text-muted">耐力／承受 DC15。不算護甲和盾的負擔。三次成功穩定，三次失敗死亡。自然 1、自然 20 只算普通成功或失敗。</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="瀕死 D20" value={dyingDie} onChange={setDyingDie} />
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={previewDying}>預覽檢定</button>
          <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg disabled:opacity-40" disabled={!dyingPreview || !fighter.dying.active || fighter.dying.dead || fighter.dying.stable} onClick={confirmDying}>確認這次瀕死檢定</button>
        </div>
        {dyingPreview ? <Lines title={`合計 ${dyingPreview.total}，DC ${dyingPreview.dc}，${dyingPreview.success ? "成功" : "失敗"}`} lines={dyingPreview.lines} /> : null}
        {fighter.trauma.length ? <p className="mt-3 text-sm">{fighter.trauma.join(" ")}</p> : null}
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">非戰鬥對照</h2>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="合計" value={checkTotalValue} onChange={setCheckTotalValue} />
          <label className="block text-sm">
            DC
            <select className="mt-1 rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={checkDc} onChange={(event) => setCheckDc(Number(event.target.value))}>
              {STANDARD_DCS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <p className="mt-2 text-sm">{CHECK_BAND_LABEL[band]}。標準 DC：{STANDARD_DCS.join("、")}。</p>
      </section>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm">
      {label}
      <input className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" inputMode="numeric" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function FighterCard({ title, row }: { title: string; row: TestFighter }) {
  return (
    <article className="rounded-[var(--radius-sm)] border border-border px-3 py-3">
      <p className="kicker">{title}</p>
      <p className="mt-1 font-serif text-2xl tabular-nums">{row.hp.current}/{row.hp.max}</p>
      <p className="mt-2 text-sm">{PARTS.map((part) => `${part.label} ${row.parts[part.id]}`).join(" · ")}</p>
      {row.gear?.armor ? (
        <p className="mt-1 text-sm text-muted">
          護甲分配 頭 {row.gear.armor.groups.head} · 軀幹 {row.gear.armor.groups.torso} · 手 {row.gear.armor.groups.hands} · 腳 {row.gear.armor.groups.feet}
        </p>
      ) : null}
      <ul className="mt-2 space-y-1 text-sm text-muted">
        {gearLines(row.gear).map((line) => <li key={line}>{line}</li>)}
      </ul>
    </article>
  );
}

function Lines({ title, lines }: { title: string; lines: ModLine[] }) {
  return (
    <div className="mt-3">
      <p className="text-sm">{title}</p>
      <ul className="mt-1 space-y-1 text-sm text-muted">
        {lines.map((row) => <li key={`${row.source}-${row.value}`}>{row.source} {row.value}</li>)}
      </ul>
    </div>
  );
}

function PreviewCard({
  preview,
  beforeFighterGear,
  beforeDummyGear,
  side,
  defense,
}: {
  preview: FightPreview;
  beforeFighterGear: GearLoadout | null;
  beforeDummyGear: GearLoadout | null;
  side: FightInput["side"];
  defense: DefenseChoice;
}) {
  const attacker = side === "player-attack" ? "測試員" : "木樁";
  const target = side === "player-attack" ? "木樁" : "測試員";
  const beforeGear = side === "player-attack" ? beforeFighterGear : beforeDummyGear;
  const afterGear = side === "player-attack" ? preview.gear : preview.targetGear;
  const beforeDefense = side === "incoming" ? beforeFighterGear : beforeDummyGear;
  const afterDefense = side === "incoming" ? preview.gear : preview.targetGear;
  return (
    <section className="mt-6 rounded-[var(--radius-sm)] border border-border px-3 py-3">
      <h2 className="font-serif text-xl">結算預覽</h2>
      <p className="mt-2 text-sm">{attacker} → {target}。{side === "incoming" ? (defense === "block" ? "Block" : "Dodge") : "對抗固定防禦 DC"}。{preview.note}</p>
      {!preview.ok ? null : (
        <>
          <p className="mt-2 text-sm">優勢 {preview.lines[0]?.value ?? 0}，劣勢 {preview.lines[1]?.value ?? 0}，抵消 {preview.lines[2]?.value ?? 0}。</p>
          <div className="mt-3 space-y-2">
            {preview.strikes.map((row, index) => (
              <article key={`${row.weapon}-${index}`} className="rounded-[var(--radius-sm)] bg-surface px-3 py-2">
                <p className="text-sm">{index + 1}. {row.weapon}，{PART_LABEL[row.part]}{row.called ? "，指定" : "，GM 選定"}{row.die == null ? "，不擲骰" : `，採用骰 ${row.die}`}</p>
                {row.lines.length ? <p className="mt-1 text-sm text-muted">{row.lines.map((line) => `${line.source} ${line.value}`).join(" · ")}{row.total == null ? "" : ` · 合計 ${row.total}`}</p> : null}
                <p className="mt-1 text-sm">{row.grade}</p>
                <p className="mt-1 text-sm tabular-nums">原傷 {row.raw} · 盾吸收 {row.shield} · 部位 AP {row.ap} · 破甲 {row.pierce} · 有效護甲 {row.effectiveAp} · 實際 {row.actual}</p>
              </article>
            ))}
          </div>
          <p className="mt-3 text-sm tabular-nums">HP {preview.beforeHp} → {preview.afterHp}</p>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <p>出手裝備，結算前</p>
              {gearLines(beforeGear).map((line) => <p key={`before-${line}`} className="text-muted">{line}</p>)}
            </div>
            <div>
              <p>出手裝備，結算後</p>
              {gearLines(afterGear).map((line) => <p key={`after-${line}`} className="text-muted">{line}</p>)}
            </div>
            <div>
              <p>防守裝備，結算前</p>
              {gearLines(beforeDefense).map((line) => <p key={`def-before-${line}`} className="text-muted">{line}</p>)}
            </div>
            <div>
              <p>防守裝備，結算後</p>
              {gearLines(afterDefense).map((line) => <p key={`def-after-${line}`} className="text-muted">{line}</p>)}
            </div>
          </div>
          <p className="mt-3 text-sm">{preview.weaponWear}</p>
          <p className="mt-1 text-sm text-muted">{preview.durabilityNote}</p>
          <p className="mt-2 text-sm">行動預覽：Main {flag(preview.turn.main)} · Bonus {flag(preview.turn.bonus)} · 移動 {flag(preview.turn.movement)} · Reaction {flag(preview.turn.reaction)}</p>
          <p className="mt-1 text-sm">{preview.dying.dead ? "死亡，資料保留。" : preview.dying.active ? `瀕死。成功 ${preview.dying.successes}，失敗 ${preview.dying.failures}。` : "沒有進入瀕死。"}</p>
          {preview.disabled.length ? <p className="mt-1 text-sm">部位歸零：{preview.disabled.map((id) => PART_LABEL[id]).join("、")}。只記狀態，不套用未確認的失能懲罰。</p> : null}
          {preview.trauma.map((line) => <p key={line} className="mt-1 text-sm">{line}</p>)}
          {preview.jam.map((line) => <p key={line} className="mt-1 text-sm">{line}</p>)}
        </>
      )}
    </section>
  );
}
