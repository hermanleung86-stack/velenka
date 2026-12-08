import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { STANDARD_DCS } from "@/lib/sheet/checks";
import { ARMOR_TABLE, WEAPONS, gearTemps, weaponById } from "@/lib/sheet/gear";
import type { LabSession } from "@/lib/sheet/encounter-rules";
import {
  confirmEncounterFn,
  createEncounterFn,
  equipEncounterFn,
  initiativeEncounterFn,
  loadEncounterFn,
  previewEncounterFn,
  roundEncounterFn,
  zoneEncounterFn,
} from "@/lib/sheet/encounter-api";

const PARTS = [
  ["head", "頭"],
  ["torso", "軀幹"],
  ["lhand", "左手"],
  ["rhand", "右手"],
  ["lfoot", "左腳"],
  ["rfoot", "右腳"],
] as const;

type PartId = (typeof PARTS)[number][0];

function freshTicket() {
  return `set-${crypto.randomUUID()}`;
}

export function EncounterDesk() {
  const [session, setSession] = useState<LabSession | null>(null);
  const [notice, setNotice] = useState("讀取隔離測試場。這裡沒有正式角色。");
  const [attackerId, setAttackerId] = useState("lab-lin");
  const [targetId, setTargetId] = useState("lab-npc-guard");
  const [weaponId, setWeaponId] = useState("dagger");
  const [die, setDie] = useState("16");
  const [initDie, setInitDie] = useState("12");
  const [zone, setZone] = useState("0");
  const [ap, setAp] = useState(6);
  const [dc, setDc] = useState(10);
  const [part, setPart] = useState<PartId>("torso");
  const [defense, setDefense] = useState<"dodge" | "block">("dodge");
  const [side, setSide] = useState<"player-attack" | "incoming">("player-attack");
  const [mod, setMod] = useState("0");
  const [previewText, setPreviewText] = useState("");
  const [ticket, setTicket] = useState("set-pending-ticket");

  async function reload() {
    const loaded = await loadEncounterFn();
    setSession(loaded?.session ?? null);
    if (!loaded) setNotice("測試場還沒建立。建立只給 GM，而且只寫隔離檔。");
  }

  useEffect(() => {
    void reload().catch((error: unknown) => setNotice(error instanceof Error ? error.message : "讀不到測試場"));
  }, []);

  useEffect(() => {
    setTicket(freshTicket());
  }, [attackerId, targetId, weaponId, die, dc, part, defense, side, mod]);

  function request(id: string) {
    if (!session) throw new Error("沒有場次");
    const attacker = session.actors.find((row) => row.id === attackerId);
    const target = session.actors.find((row) => row.id === targetId);
    return {
      id,
      attackerId,
      targetId,
      side,
      defense,
      weaponId,
      cover: "none" as const,
      advantage: 0,
      disadvantage: 0,
      dc,
      mods: Number(mod) ? [{ source: "GM 情境", value: Number(mod) }] : [],
      swings: [{ die: Number(die), part, called: false }],
      expected: {
        sessionRev: session.rev,
        attackerRev: attacker?.rev ?? 0,
        targetRev: target?.rev ?? 0,
      },
    };
  }

  function take(result: { error?: string; session?: LabSession; note?: string } | LabSession, done: string) {
    if (result && typeof result === "object" && "error" in result && result.error) {
      setNotice(result.error);
      if (result.session) setSession(result.session);
      return;
    }
    const next = result && typeof result === "object" && "session" in result ? result.session : result;
    if (next && "actors" in next) setSession(next);
    setNotice(done);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <p className="kicker">Batch 3.5 · 測試場</p>
      <h1 className="mt-1 font-serif text-3xl">場次整合</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{notice}</p>
      <p className="mt-2 text-sm">
        <Link to="/dev/combat" className="underline">戰鬥試算</Link>
        <span className="mx-2 text-muted">·</span>
        <Link to="/dev/gear" className="underline">裝備試算</Link>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => void reload()}>重新讀取</button>
        <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" onClick={() => void createEncounterFn().then((next) => { setSession(next); setNotice("已建立三名測試角色和兩名 NPC。正式角色沒有被讀寫。"); }).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "建立失敗"))}>GM 建立測試場</button>
        <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => void roundEncounterFn().then((result) => take(result, "這一輪開始。行動順序已排。")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "不能開輪"))}>GM 開始這一輪</button>
      </div>
      {session ? (
        <>
          <p className="mt-4 text-sm">場次 {session.id} · 第 {session.round} 輪 · 版本 {session.rev} · 輪到 {session.actors.find((row) => row.id === session.activeId)?.name ?? "尚未排先攻"}</p>
          {session.order.length ? <p className="mt-1 text-sm">順序 {session.order.map((id) => session.actors.find((row) => row.id === id)?.name ?? id).join(" → ")}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="text-sm">先攻骰
              <input className="ml-2 w-16 rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={initDie} onChange={(event) => setInitDie(event.target.value)} />
            </label>
            <label className="text-sm">Zone
              <input className="ml-2 w-16 rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={zone} onChange={(event) => setZone(event.target.value)} />
            </label>
            <label className="text-sm">護甲 AP
              <select className="ml-2 rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={ap} onChange={(event) => setAp(Number(event.target.value))}>
                {ARMOR_TABLE.map((row) => <option key={row.ap} value={row.ap}>{row.ap}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {session.actors.map((row) => {
              const temps = row.character.gear ? gearTemps(row.character.gear) : null;
              const attrs = (row.character.attributes ?? []).map((item) => `${item.name} ${item.value}/${item.skillValue}`).join(" · ");
              return (
                <article key={row.id} className="rounded-[var(--radius-sm)] border border-border px-3 py-3">
                  <p className="kicker">{row.kind === "npc" ? "NPC" : row.ownerId}</p>
                  <h2 className="font-serif text-xl">{row.name}</h2>
                  <p className="mt-1 text-sm">{attrs}</p>
                  <p className="mt-1 text-sm text-muted">出身 {row.character.origin || "未填"}。沒有已確認的 Origin 加值。Experience 不加優勢。</p>
                  <p className="mt-1 text-sm tabular-nums">生命 {row.character.hp.current}/{row.character.hp.max} · 能量 {row.character.energy.current}/{row.character.energy.max} · 壓力 {row.character.stress.current}/{row.character.stress.max}</p>
                  {row.character.parts ? <p className="mt-1 text-sm tabular-nums">頭 {row.character.parts.head} · 軀幹 {row.character.parts.torso} · 左手 {row.character.parts.lhand} · 右手 {row.character.parts.rhand} · 左腳 {row.character.parts.lfoot} · 右腳 {row.character.parts.rfoot}</p> : null}
                  <p className="mt-1 text-sm">Zone {row.zone} · 先攻 {row.initiative ?? "—"} · 版本 {row.rev}</p>
                  <p className="mt-1 text-sm text-muted">{row.initiativeNote}</p>
                  <p className="mt-1 text-sm">Temp {temps ? `${temps.body}` : "0"}。最大生命不跟 Temp 變。舊護甲欄 {row.character.armor || 0} 不加進 AP。</p>
                  <p className="mt-1 text-sm">{row.character.gear?.hands.map((hand) => `${weaponById(hand.templateId)?.name ?? hand.templateId} 耐久 ${hand.durability}`).join("、") || "手上沒有新武器"}</p>
                  <p className="mt-1 text-sm">{row.character.gear?.armor ? `護甲 AP${row.character.gear.armor.ap} 耐久 ${row.character.gear.armor.durability}${row.character.gear.armor.equipped ? "" : "（卸下）"}` : "沒有新護甲"}{row.character.gear?.shield ? ` · 盾 ${row.character.gear.shield.size} 耐久 ${row.character.gear.shield.durability}${row.character.gear.shield.equipped ? "" : "（卸下）"}` : ""}</p>
                  <p className="mt-1 text-sm">{row.dying.dead ? "死亡，資料保留" : row.dying.active ? `瀕死 失敗 ${row.dying.failures}` : "未瀕死"}</p>
                  <p className="mt-1 text-sm text-muted">Main {row.turn.main ? "已用" : "未用"} · Bonus {row.turn.bonus ? "已用" : "未用"} · 移動 {row.turn.movement ? "已用" : "未用"} · Reaction {row.turn.reaction ? "已用" : "未用"}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void initiativeEncounterFn({ data: { actorId: row.id, die: row.kind === "npc" ? null : Number(initDie) } }).then((result) => take(result, result && "note" in result && result.note ? result.note : "先攻已記入")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "先攻失敗"))}>{row.kind === "npc" ? "固定先攻" : "記入先攻"}</button>
                    <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void zoneEncounterFn({ data: { actorId: row.id, zone: Number(zone) } }).then((result) => take(result, "Zone 已更新")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Zone 失敗"))}>設定 Zone</button>
                    <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void equipEncounterFn({ data: { actorId: row.id, kind: "weapon", templateId: weaponId } }).then((result) => take(result, "note" in result && result.note ? result.note : "已裝備")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "裝備失敗"))}>裝備所選武器</button>
                    <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void equipEncounterFn({ data: { actorId: row.id, kind: "drop", templateId: weaponId } }).then((result) => take(result, "已卸下武器")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "卸下失敗"))}>卸下</button>
                    <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void equipEncounterFn({ data: { actorId: row.id, kind: "armor", ap } }).then((result) => take(result, "note" in result && result.note ? result.note : "已穿上")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "護甲失敗"))}>穿上護甲</button>
                    <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void equipEncounterFn({ data: { actorId: row.id, kind: "toggle", piece: "armor", equipped: !row.character.gear?.armor?.equipped } }).then((result) => take(result, "護甲穿脫已更新")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "穿脫失敗"))}>穿脫護甲</button>
                    {row.character.gear?.shield ? <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-xs" onClick={() => void equipEncounterFn({ data: { actorId: row.id, kind: "toggle", piece: "shield", equipped: !row.character.gear?.shield?.equipped } }).then((result) => take(result, "盾牌穿脫已更新")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "盾失敗"))}>穿脫盾</button> : null}
                  </div>
                </article>
              );
            })}
          </div>
          <section className="mt-6">
            <h2 className="font-serif text-xl">這一擊</h2>
            <p className="mt-1 text-sm text-muted">結算編號 {ticket}。同一編號再確認不會再扣。改了骰或目標才換一筆。</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="text-sm">攻擊者
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={attackerId} onChange={(event) => setAttackerId(event.target.value)}>
                  {session.actors.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </label>
              <label className="text-sm">目標
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={targetId} onChange={(event) => setTargetId(event.target.value)}>
                  {session.actors.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </label>
              <label className="text-sm">方向
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={side} onChange={(event) => setSide(event.target.value as typeof side)}>
                  <option value="player-attack">攻擊，對固定 DC</option>
                  <option value="incoming">打到角色，先選 Dodge 或 Block</option>
                </select>
              </label>
              <label className="text-sm">被打時
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={defense} onChange={(event) => setDefense(event.target.value as typeof defense)}>
                  <option value="dodge">Dodge</option>
                  <option value="block">Block</option>
                </select>
              </label>
              <label className="text-sm">武器
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={weaponId} onChange={(event) => setWeaponId(event.target.value)}>
                  {WEAPONS.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                </select>
              </label>
              <label className="text-sm">實體骰
                <input className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={die} onChange={(event) => setDie(event.target.value)} />
              </label>
              <label className="text-sm">部位
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={part} onChange={(event) => setPart(event.target.value as PartId)}>
                  {PARTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="text-sm">DC
                <select className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={dc} onChange={(event) => setDc(Number(event.target.value))}>
                  {STANDARD_DCS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="text-sm">GM 情境修正
                <input className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2" value={mod} onChange={(event) => setMod(event.target.value)} />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => void previewEncounterFn({ data: request(`preview-${ticket.slice(4)}`) }).then((result) => {
                if ("error" in result && result.error) { setPreviewText(String(result.error)); return; }
                if (!("preview" in result)) { setPreviewText("預覽沒有結果。"); return; }
                const hit = result.preview.strikes[0];
                setPreviewText([result.profile.notes.join(" "), result.preview.grades.join(" / "), hit ? `原傷 ${hit.raw}，盾 ${hit.shield}，AP ${hit.ap}，破甲 ${hit.pierce}，實際 ${hit.actual}` : "", `生命 ${result.preview.beforeHp} → ${result.preview.afterHp}`, "預覽沒有寫入。"].filter(Boolean).join(" "));
              }).catch((error: unknown) => setPreviewText(error instanceof Error ? error.message : "預覽失敗"))}>預覽，不寫入</button>
              <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" onClick={() => void confirmEncounterFn({ data: request(ticket) }).then((result) => {
                if ("error" in result && result.error) { setNotice(String(result.error)); return; }
                if (!("session" in result)) return;
                setSession(result.session);
                setNotice(result.replay ? "同一筆已經確認過，沒有再扣。" : "已寫進隔離測試場。重整後還在。正式資料庫沒有動。");
              }).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "確認失敗"))}>確認寫入測試場</button>
              <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => setTicket(freshTicket())}>下一筆</button>
            </div>
            {previewText ? <p className="mt-3 text-sm leading-relaxed">{previewText}</p> : null}
          </section>
          <section className="mt-6">
            <h2 className="font-serif text-xl">結算紀錄</h2>
            {session.log.length === 0 ? <p className="mt-2 text-sm text-muted">還沒有確認過的結算。</p> : session.log.map((row) => (
              <article key={row.id} className="mt-3 rounded-[var(--radius-sm)] border border-border px-3 py-3">
                <p className="text-sm">{row.id} · {row.by} · {row.rules}</p>
                <p className="mt-1 text-sm">{row.attackerId} → {row.targetId} · {new Date(row.at).toISOString()}</p>
                <p className="mt-1 text-sm tabular-nums">目標生命 {row.before.targetHp} → {row.after.targetHp} · 武器耐久 {row.before.weaponDurability ?? "—"} → {row.after.weaponDurability ?? "—"} · 護甲耐久 {row.before.armorDurability ?? "—"} → {row.after.armorDurability ?? "—"} · 盾耐久 {row.before.shieldDurability ?? "—"} → {row.after.shieldDurability ?? "—"}</p>
                <p className="mt-1 text-sm">{row.sources.map((item) => `${item.source} ${item.value}`).join(" · ")}</p>
                <p className="mt-1 text-sm text-muted">{row.grades.join(" / ")}</p>
              </article>
            ))}
          </section>
        </>
      ) : null}
    </div>
  );
}
