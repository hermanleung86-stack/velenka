import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { Link } from "@tanstack/react-router";
import { StickyPortrait } from "@/components/sticky-portrait";
import type { HubCard } from "@/lib/sheet/hub";
import { gmAdjustStatFn, gmSetChecksFn } from "@/lib/sheet/server";
import { DRESS_FX } from "@/components/dress-fx";
import { GACHA_ANIMS, GachaAnimationPicker, GachaStage, SERIES_GACHA_ANIMS, gachaRevealDelay, pickGachaAnim, characterSeriesText, seriesGachaAnim, type GachaAnimId, type GachaAnimMode } from "@/components/gacha-animation";
import { THEMES } from "@/lib/theme";
import { listWardrobeFn, wardrobePath } from "@/lib/sheet/wardrobe";
import { SceneFolderPicker, touchSceneRecent } from "@/components/scene-picker";
import type { SceneItem } from "@/lib/scene-folders";
import {
  addSignupFn,
  createSessionFn,
  decideKaidanFn,
  deleteSessionFn,
  listAuditFn,
  listKaidanFn,
  listSessionsFn,
  removeSignupFn,
  createTeamFn,
  deleteTeamFn,
  getTeamFn,
  listTeamsFn,
  updateTeamFn,
  restTeamFn,
  unlockTeamItemsFn,
  drawTeamGachaFn,
  grantTeamRewardsFn,
  getTeamRewardsFn,
  type GachaPrize,
  applyTeamForcedLookFn,
  clearTeamForcedLookFn,
  getTeamForcedLookFn,
  type GmTeam,
} from "@/lib/sheet/admin-desks";

const inputCls = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30";
const btnCls = "h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-4 text-sm text-bg transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";
const ghostCls = "h-10 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";

function when(at: number) {
  if (!at) return "";
  try {
    return new Date(at).toLocaleString("zh-HK", { hour12: false });
  } catch {
    return "";
  }
}

function errText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function SessionsDesk() {
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: ["gm-sessions"],
    queryFn: () => listSessionsFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const [startsAt, setStartsAt] = useState("");
  const [script, setScript] = useState("");
  const [capacity, setCapacity] = useState(5);
  const [minPlayers, setMinPlayers] = useState(3);
  const [note, setNote] = useState("");
  const [signupName, setSignupName] = useState<Record<string, string>>({});
  const [signupContact, setSignupContact] = useState<Record<string, string>>({});

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["gm-sessions"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
  };
  const create = useMutation({
    mutationFn: () =>
      createSessionFn({
        data: { clerkPin: ADMIN_PIN, startsAt: startsAt.trim(), script: script.trim(), capacity, minPlayers, note: note.trim() },
      }),
    onSuccess: () => {
      setStartsAt("");
      setScript("");
      setNote("");
      refresh();
      toast.success("場次已開");
    },
    onError: (error) => toast.error(errText(error, "開不到場次")),
  });
  const removeSession = useMutation({
    mutationFn: (id: string) => deleteSessionFn({ data: { clerkPin: ADMIN_PIN, id } }),
    onSuccess: () => {
      refresh();
      toast.success("場次已刪");
    },
    onError: (error) => toast.error(errText(error, "刪不到")),
  });
  const addSignup = useMutation({
    mutationFn: (sessionId: string) =>
      addSignupFn({
        data: {
          clerkPin: ADMIN_PIN,
          sessionId,
          name: (signupName[sessionId] ?? "").trim(),
          contact: (signupContact[sessionId] ?? "").trim(),
        },
      }),
    onSuccess: (_result, sessionId) => {
      setSignupName((prev) => ({ ...prev, [sessionId]: "" }));
      setSignupContact((prev) => ({ ...prev, [sessionId]: "" }));
      refresh();
      toast.success("已加報名");
    },
    onError: (error) => toast.error(errText(error, "加不到報名")),
  });
  const removeSignup = useMutation({
    mutationFn: (id: string) => removeSignupFn({ data: { clerkPin: ADMIN_PIN, id } }),
    onSuccess: () => {
      refresh();
      toast.success("已移除報名");
    },
    onError: (error) => toast.error(errText(error, "移除不到")),
  });

  return (
    <div className="mt-2 space-y-2">
      <section className="rounded-[var(--radius-sm)] border border-border p-2.5">
        <h3 className="font-serif text-lg">開新場次</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <input value={startsAt} onChange={(e) => setStartsAt(e.target.value)} placeholder="日期時間" className={inputCls} />
          <input value={script} onChange={(e) => setScript(e.target.value)} placeholder="劇本名" className={inputCls} />
          <label className="text-xs text-muted">
            人數上限
            <input type="number" min={1} max={20} value={capacity} onChange={(e) => setCapacity(Number(e.target.value) || 5)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-muted">
            成團人數
            <input type="number" min={1} max={20} value={minPlayers} onChange={(e) => setMinPlayers(Number(e.target.value) || 3)} className={`${inputCls} mt-1`} />
          </label>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="備註" className={`${inputCls} mt-2`} />
        <button type="button" disabled={create.isPending || !startsAt.trim()} onClick={() => create.mutate()} className={`${btnCls} mt-3`}>
          {create.isPending ? "開緊…" : "開場次"}
        </button>
      </section>

      {sessions.isLoading ? <p className="text-sm text-muted">讀取場次…</p> : null}
      {sessions.isError ? <p className="rounded-[var(--radius-sm)] border border-border p-2.5 text-sm text-hp">場次載入失敗。</p> : null}
      {sessions.data && sessions.data.length === 0 ? (
        <div className="rounded-[var(--radius-sm)] border border-dashed border-border p-2.5">
          <p className="text-sm text-muted">還沒有場次。</p>
          <button type="button" className={`${btnCls} mt-3`} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            去上面開場次 ›
          </button>
        </div>
      ) : null}
      <div className="grid items-start gap-2 xl:grid-cols-2">
      {(sessions.data ?? []).map((session) => {
        const count = session.signups.length;
        const state = count >= session.capacity ? "已滿" : count >= session.minPlayers ? "已成團" : `還差 ${session.minPlayers - count} 人成團`;
        return (
          <article key={session.id} className="rounded-[var(--radius-sm)] border border-border p-2.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-serif text-lg">{session.startsAt}</h3>
              {session.script ? <span className="text-sm">{session.script}</span> : null}
              <span className="text-sm text-muted">
                {count}/{session.capacity} 人 · {state}
              </span>
            </div>
            {session.note ? <p className="mt-1 text-sm text-muted">{session.note}</p> : null}
            {count === 0 ? <p className="mt-2 text-sm text-muted">還沒有人報名。</p> : null}
            <ul className="mt-2 space-y-1">
              {session.signups.map((signup) => (
                <li key={signup.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">
                    {signup.name}
                    {signup.contact ? <span className="text-muted"> · {signup.contact}</span> : null}
                  </span>
                  <button type="button" disabled={removeSignup.isPending} onClick={() => removeSignup.mutate(signup.id)} className={ghostCls}>
                    移除
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={signupName[session.id] ?? ""}
                onChange={(e) => setSignupName((prev) => ({ ...prev, [session.id]: e.target.value }))}
                placeholder="報名者名字"
                className={inputCls}
              />
              <input
                value={signupContact[session.id] ?? ""}
                onChange={(e) => setSignupContact((prev) => ({ ...prev, [session.id]: e.target.value }))}
                placeholder="聯絡"
                className={inputCls}
              />
              <button
                type="button"
                disabled={addSignup.isPending || !(signupName[session.id] ?? "").trim()}
                onClick={() => addSignup.mutate(session.id)}
                className={btnCls}
              >
                加報名
              </button>
            </div>
            <button
              type="button"
              disabled={removeSession.isPending}
              onClick={() => {
                if (window.confirm(`刪掉 ${session.startsAt} 這一場？報名名單一齊刪。`)) removeSession.mutate(session.id);
              }}
              className={`${ghostCls} mt-3 text-hp`}
            >
              刪場次
            </button>
          </article>
        );
      })}
      </div>
    </div>
  );
}

export function KaidanDesk() {
  const queryClient = useQueryClient();
  const rows = useQuery({
    queryKey: ["kaidan"],
    queryFn: () => listKaidanFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const decide = useMutation({
    mutationFn: (input: { id: string; approve: boolean }) =>
      decideKaidanFn({ data: { clerkPin: ADMIN_PIN, ...input } }),
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: ["kaidan"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      toast.success(input.approve ? "已批准" : "已退回");
    },
    onError: (error) => toast.error(errText(error, "處理不到")),
  });
  const pending = (rows.data ?? []).filter((row) => row.status === "pending");
  const decided = (rows.data ?? []).filter((row) => row.status !== "pending");

  return (
    <div className="mt-2 space-y-2">
      {rows.isLoading ? <p className="text-sm text-muted">讀取投稿…</p> : null}
      {rows.isError ? <p className="rounded-[var(--radius-sm)] border border-border p-2.5 text-sm text-hp">投稿載入失敗。</p> : null}
      {rows.data && pending.length === 0 ? (
        <p className="rounded-[var(--radius-sm)] border border-border p-2.5 text-sm text-muted">沒有待審投稿。</p>
      ) : null}
      <div className="grid items-start gap-2 xl:grid-cols-2">
      {pending.map((row) => (
        <article key={row.id} className="rounded-[var(--radius-sm)] border border-border p-2.5">
          <h3 className="font-serif text-lg">{row.title}</h3>
          <p className="mt-1 text-xs text-muted">
            {row.place} · {row.nickname || "匿名市民"} · {when(row.at)}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{row.content}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, approve: true })} className={btnCls}>
              批准上架
            </button>
            <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, approve: false })} className={ghostCls}>
              退回
            </button>
          </div>
        </article>
      ))}
      </div>
      {decided.length ? (
        <section className="rounded-[var(--radius-sm)] border border-border p-2.5">
          <h3 className="font-serif text-lg">已處理</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {decided.map((row) => (
              <li key={row.id} className="flex flex-wrap gap-x-2">
                <span>{row.title}</span>
                <span className="text-muted">
                  {row.status === "approved" ? "已批准" : "已退回"} · {when(row.decidedAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export function AuditDesk() {
  const rows = useQuery({
    queryKey: ["admin-audit"],
    queryFn: () => listAuditFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  return (
    <div className="mt-6 space-y-3">
      {rows.isLoading ? <p className="text-sm text-muted">讀取紀錄…</p> : null}
      {rows.isError ? <p className="rounded-[var(--radius-sm)] border border-border p-2.5 text-sm text-hp">紀錄載入失敗。</p> : null}
      {rows.data && rows.data.length === 0 ? (
        <p className="rounded-[var(--radius-sm)] border border-dashed border-border p-2.5 text-sm text-muted">還沒有紀錄。</p>
      ) : null}
      <ul className="space-y-1">
        {(rows.data ?? []).map((row) => (
          <li key={row.id} className="flex flex-wrap items-baseline gap-x-3 rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm">
            <span className="font-serif">{row.action}</span>
            {row.detail ? <span className="min-w-0 flex-1 truncate text-muted">{row.detail}</span> : null}
            <span className="text-xs text-muted">{when(row.at)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 強制背景＋特效（場景頁用）：揀隊伍號碼，暫時取代全隊角色卡背景/特效直到 GM 停。 */
export function TeamForcedLookPanel() {
  const queryClient = useQueryClient();
  const teams = useQuery({
    queryKey: ["gm-teams"],
    queryFn: () => listTeamsFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const [code, setCode] = useState("");
  const [scenePick, setScenePick] = useState<SceneItem | null>(null);
  const [fxPick, setFxPick] = useState("");
  const forced = useQuery({
    queryKey: ["team-forced-look", code],
    queryFn: () => getTeamForcedLookFn({ data: { clerkPin: ADMIN_PIN, code } }),
    enabled: Boolean(code),
  });
  const applyLook = useMutation({
    mutationFn: (input: { bgSrc?: string; bgLabel?: string; fx?: string }) =>
      applyTeamForcedLookFn({ data: { clerkPin: ADMIN_PIN, code, ...input } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["team-forced-look"] });
      toast.success(`已強制套用到全隊 ${result.count} 人，直到你停為止`);
    },
    onError: (error) => toast.error(errText(error, "套用不到")),
  });
  const clearLook = useMutation({
    mutationFn: (part: "bg" | "fx" | "all") =>
      clearTeamForcedLookFn({ data: { clerkPin: ADMIN_PIN, code, part } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["team-forced-look"] });
      toast.success("已還原玩家自己嘅背景同特效");
    },
    onError: (error) => toast.error(errText(error, "還原不到")),
  });
  const slimBtn = "team-compact h-7 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-fg px-3 text-[13px] text-bg transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";
  const slimGhost = "team-compact h-7 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-elevated px-2.5 text-[13px] transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";
  return (
    <div className="space-y-1.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="shrink-0 text-xs text-muted">隊伍</span>
        <select className="team-compact h-7 min-w-40 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-[13px] outline-none focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30"
          value={code} aria-label="揀隊伍套用強制背景特效"
          onChange={(event) => { setCode(event.target.value); setScenePick(null); setFxPick(""); }}>
          <option value="">揀一隊…</option>
          {(teams.data ?? []).map((team) => (
            <option key={team.code} value={team.code}>{team.code}{team.name ? ` ${team.name}` : ""}（{team.memberTabIds.length} 人）</option>
          ))}
        </select>
        {teams.isLoading ? <span className="text-[11px] text-muted">讀取隊伍…</span> : teams.isError ? <span className="text-[11px] text-hp">隊伍載入失敗</span> : !code ? null : forced.isLoading ? <span className="text-[11px] text-muted">讀取強制狀態…</span> : forced.isError ? <span className="text-[11px] text-hp">強制狀態載入失敗</span> : null}
      </div>
      {code ? (
        <section className="flex min-h-0 flex-col rounded-[var(--radius-sm)] border border-border p-2">
          <div className="flex h-6 shrink-0 items-center gap-1.5">
            <span className="shrink-0 text-xs">強制背景＋特效</span>
            <span className={`shrink-0 rounded-full px-1.5 py-px text-[11px] ${forced.data?.look ? "bg-fg text-bg" : "bg-elevated text-muted"}`}>
              {forced.data?.look ? "生效中" : "冇強制"}
            </span>
            <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
              {forced.data?.look
                ? `${forced.data.look.bgLabel || "（冇背景）"}${forced.data.look.fx ? ` · 特效 ${DRESS_FX.find((row) => row.id === forced.data.look!.fx)?.label ?? forced.data.look.fx}` : ""} · ${forced.data.count} 人 · ${when(forced.data.look.appliedAt)}`
                : ""}
            </span>
          </div>
          <div className="mt-1.5 h-[320px] min-h-0 shrink-0">
            <SceneFolderPicker
              compact
              selectedSrc={scenePick?.src ?? null}
              pickVerb="揀做強制背景"
              onPick={(item) => setScenePick(item)}
            />
          </div>
          <div className="mt-1.5 flex shrink-0 flex-wrap items-center gap-1.5">
            <button type="button" className={`${slimBtn} max-w-full truncate`} disabled={!scenePick || applyLook.isPending}
              onClick={() => { if (!scenePick) return; touchSceneRecent(scenePick, queryClient); applyLook.mutate({ bgSrc: scenePick.src, bgLabel: scenePick.label }); }}>
              強制換背景{scenePick ? `：${scenePick.label}` : ""}
            </button>
            <button type="button" className={slimGhost} disabled={clearLook.isPending}
              onClick={() => clearLook.mutate("bg")}>還原背景</button>
            <span aria-hidden className="h-5 w-px shrink-0 bg-border" />
            {DRESS_FX.map((fx) => (
              <button key={fx.id} type="button" aria-pressed={fxPick === fx.id}
                className={`team-compact h-6 shrink-0 whitespace-nowrap rounded-full border px-2 text-xs ${fxPick === fx.id ? "border-fg bg-elevated" : "border-border"}`}
                onClick={() => setFxPick(fxPick === fx.id ? "" : fx.id)}>
                {fx.label}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex shrink-0 flex-wrap gap-1.5">
            <button type="button" className={slimBtn} disabled={!fxPick || applyLook.isPending}
              onClick={() => applyLook.mutate({ fx: fxPick })}>
              強制特效
            </button>
            <button type="button" className={slimGhost} disabled={clearLook.isPending}
              onClick={() => clearLook.mutate("fx")}>清除特效</button>
            <button type="button" className={`${slimGhost} text-hp`} disabled={clearLook.isPending}
              onClick={() => clearLook.mutate("all")}>全部還原</button>
          </div>
        </section>

      ) : null}
    </div>
  );
}

type TeamStatField = "hp" | "stress" | "energy" | "leadership" | "morale" | "moraleLawful" | "moraleFree" | "moraleGood" | "moraleEvil";

// 隊伍頁 header 只做揀隊（號碼查看／隊伍 chips／開新隊／改隊員／刪隊伍）。
// 模組開始／結束唔再喺隊伍頁；後端 startTeamMissionFn／endTeamMissionFn 保留。
export function TeamDesk({ cards }: { cards: HubCard[] }) {
  const queryClient = useQueryClient();
  const teams = useQuery({
    queryKey: ["gm-teams"],
    queryFn: () => listTeamsFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const [lookup, setLookup] = useState("");
  const [viewed, setViewed] = useState<GmTeam | null>(null);
  const [emptyCode, setEmptyCode] = useState("");
  // 開新隊 / 改隊員共用一個 overlay，panel 單值保證互斥；兩邊各自有
  // name / picked / 搜尋 state，唔會互相污染。
  const [panel, setPanel] = useState<"create" | "edit" | null>(null);
  const [createName, setCreateName] = useState("");
  const [editName, setEditName] = useState("");
  const [formCode, setFormCode] = useState("");
  const [createPicked, setCreatePicked] = useState<string[]>([]);
  const [editPicked, setEditPicked] = useState<string[]>([]);
  const [createFind, setCreateFind] = useState("");
  const [editFind, setEditFind] = useState("");
  const [statOverride, setStatOverride] = useState<Record<string, number>>({});
  const [statPending, setStatPending] = useState<Record<string, boolean>>({});
  const [bagTabId, setBagTabId] = useState<string | null>(null);
  const [checkOverride, setCheckOverride] = useState<Record<string, boolean[]>>({});
  const [clearingChecks, setClearingChecks] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockTab, setUnlockTab] = useState<"wardrobe" | "theme" | "fx">("wardrobe");
  const [unlockPicked, setUnlockPicked] = useState<Record<string, string>>({});
  const [unlockFind, setUnlockFind] = useState("");
  const [unlockKind, setUnlockKind] = useState("全部");
  // 派東西（全隊解鎖）每個類別預設收起，逐類展開。
  const [unlockOpenKinds, setUnlockOpenKinds] = useState<Record<string, boolean>>({});
  const [gachaOpen, setGachaOpen] = useState(false);
  const [gachaPool, setGachaPool] = useState<"all" | "wardrobe" | "theme" | "fx">("all");
  const [gachaTarget, setGachaTarget] = useState("");
  const [gachaPhase, setGachaPhase] = useState<"idle" | "shaking" | "revealed">("idle");
  const [gachaPrize, setGachaPrize] = useState<GachaPrize | null>(null);
  const [gachaAnimMode, setGachaAnimMode] = useState<GachaAnimMode>("series");
  const [gachaAnim, setGachaAnim] = useState<GachaAnimId>("capsule");
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantTarget, setGrantTarget] = useState("");
  const [grantGrowth, setGrantGrowth] = useState(6);
  const [grantDraws, setGrantDraws] = useState(1);
  const [grantCoupons, setGrantCoupons] = useState(0);
  // 示範／試播：只播動畫，唔派獎、唔扣次數。
  const [demoPhase, setDemoPhase] = useState<"idle" | "shaking" | "revealed">("idle");
  const [demoLabel, setDemoLabel] = useState("");
  const [grantPin, setGrantPin] = useState("");
  const grantRewards = useMutation({
    mutationFn: () => grantTeamRewardsFn({ data: { clerkPin: grantPin, code: viewed!.code, tabId: grantTarget || undefined, growth: grantGrowth, draws: grantDraws, coupons: grantCoupons } }),
    onSuccess: (result) => {
      const ok = result.results.filter((r) => r.ok).length;
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      setGrantPin("");
      if (ok === result.results.length) { toast.success(`已派俾 ${ok} 人`); setGrantOpen(false); }
      else toast.error(`派咗 ${ok}/${result.results.length} 人，有人失敗`);
    },
    onError: (error) => { setGrantPin(""); toast.error(errText(error, "派不到")); },
  });
  const drawGacha = useMutation({
    mutationFn: () => drawTeamGachaFn({ data: { clerkPin: ADMIN_PIN, code: viewed!.code, pool: gachaPool, tabId: gachaTarget || undefined } }),
    onSuccess: (result) => {
      window.setTimeout(() => { setGachaPrize(result.prize); setGachaPhase("revealed"); }, gachaRevealDelay(result.prize.rarity));
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      const ok = result.results.filter((r) => r.ok).length;
      if (ok < result.results.length) toast.error(`解鎖 ${ok}/${result.results.length} 人，有人失敗`);
    },
    onError: (error) => { setGachaPhase("idle"); toast.error(errText(error, "抽不到")); },
  });
  const startGacha = () => { setGachaAnim((prev) => pickGachaAnim(gachaAnimMode, prev, characterSeriesText(cardOf(gachaTarget || viewed?.memberTabIds[0] || "")))); setGachaPrize(null); setGachaPhase("shaking"); drawGacha.mutate(); };
  const wardrobeRows = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn(), enabled: unlockOpen || Boolean(viewed) });
  const teamRewards = useQuery({
    queryKey: ["team-rewards", viewed?.code],
    queryFn: () => getTeamRewardsFn({ data: { clerkPin: ADMIN_PIN, code: viewed!.code } }),
    enabled: Boolean(viewed),
  });
  const unlockTeam = useMutation({
    mutationFn: () => unlockTeamItemsFn({ data: { clerkPin: ADMIN_PIN, code: viewed!.code, ids: Object.keys(unlockPicked), labels: Object.values(unlockPicked) } }),
    onSuccess: (result) => {
      const ok = result.results.filter((r) => r.ok).length;
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      if (ok === result.results.length) { toast.success(`全隊 ${ok} 人解鎖 ${result.count} 樣`); setUnlockOpen(false); setUnlockPicked({}); }
      else toast.error(`解鎖 ${ok}/${result.results.length} 人，有人失敗`);
    },
    onError: (error) => toast.error(errText(error, "解鎖不到")),
  });
  const setChecks = useMutation({
    mutationFn: (input: { tabId: string; checks: boolean[] }) =>
      gmSetChecksFn({ data: { clerkPin: ADMIN_PIN, id: input.tabId, checks: input.checks } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
    },
    onError: (error, input) => {
      setCheckOverride((prev) => { const next = { ...prev }; delete next[input.tabId]; return next; });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      toast.error(errText(error, "標記不到"));
    },
  });
  const toggleCheck = (tabId: string, checks: boolean[], index: number) => {
    const next = checks.map((v, i) => (i === index ? !v : v));
    setCheckOverride((prev) => ({ ...prev, [tabId]: next }));
    setChecks.mutate({ tabId, checks: next });
  };
  const adjustStat = useMutation({
    mutationFn: (input: { tabId: string; field: TeamStatField; value: number }) =>
      gmAdjustStatFn({ data: { clerkPin: ADMIN_PIN, id: input.tabId, field: input.field, value: input.value } }),
    onSuccess: (result) => {
      // 樂觀值已顯示；唔再寫 override，免得 props 追上後又黏住遮住之後嘅變化。
      void result;
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
    },
    onError: (error, input) => {
      setStatOverride((prev) => { const next = { ...prev }; delete next[`${input.tabId}:${input.field}`]; return next; });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      toast.error(errText(error, "調不到數值"));
    },
    onSettled: (_data, _error, input) => {
      setStatPending((prev) => ({ ...prev, [`${input.tabId}:${input.field}`]: false }));
    },
  });
  const setStat = (tabId: string, field: TeamStatField, value: number, max: number) => {
    const clamped = Math.max(0, Math.min(max, Math.round(value) || 0));
    setStatOverride((prev) => ({ ...prev, [`${tabId}:${field}`]: clamped }));
    setStatPending((prev) => ({ ...prev, [`${tabId}:${field}`]: true }));
    adjustStat.mutate({ tabId, field, value: clamped });
  };

  useEffect(() => {
    setStatOverride((prev) => {
      const next = { ...prev }; let changed = false;
      for (const card of cards) for (const f of ["hp","stress","energy","leadership","morale","moraleLawful","moraleFree","moraleGood","moraleEvil"] as const) {
        const k = `${card.tabId}:${f}`;
        const live = f === "morale" ? (card.morale ?? 0)
          : f === "moraleLawful" ? (card.moraleAxes?.lawful ?? 0)
          : f === "moraleFree" ? (card.moraleAxes?.free ?? 0)
          : f === "moraleGood" ? (card.moraleAxes?.good ?? 0)
          : f === "moraleEvil" ? (card.moraleAxes?.evil ?? 0)
          : (card[f]?.current ?? 0);
        if (k in next && next[k] === live) { delete next[k]; changed = true; }
      }
      return changed ? next : prev;
    });
  }, [cards]);
  useEffect(() => {
    setCheckOverride((prev) => {
      const next = { ...prev }; let changed = false;
      for (const card of cards) {
        const live = card.gmChecks ?? [];
        if (card.tabId in next && next[card.tabId].every((v, i) => v === Boolean(live[i]))) {
          delete next[card.tabId]; changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [cards]);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["gm-teams"] });
    void queryClient.invalidateQueries({ queryKey: ["hub"] });
    void queryClient.invalidateQueries({ queryKey: ["character"] });
    void queryClient.invalidateQueries({ queryKey: ["party-live"] });
    void queryClient.invalidateQueries({ queryKey: ["team-rewards"] });
  };
  const cardOf = (tabId: string) => cards.find((card) => card.tabId === tabId);

  const view = useMutation({
    mutationFn: (code: string) => getTeamFn({ data: { clerkPin: ADMIN_PIN, code } }),
    onSuccess: (team, code) => {
      setPanel(null);
      if (team) {
        setViewed(team);
        setEmptyCode("");
      } else {
        // 空號碼：header 顯示空隊伍，GM 可以即刻用呢個號碼建立。
        setViewed(null);
        setEmptyCode(code.trim().padStart(4, "0"));
      }
    },
    onError: (error) => toast.error(errText(error, "查不到隊伍")),
  });
  const create = useMutation({
    mutationFn: () =>
      createTeamFn({ data: { clerkPin: ADMIN_PIN, code: formCode.trim(), name: createName.trim(), memberTabIds: createPicked } }),
    onSuccess: (team) => {
      refresh();
      setPanel(null);
      setCreateName(""); setFormCode(""); setCreatePicked([]); setCreateFind("");
      setEmptyCode("");
      setViewed(team);
      toast.success(`隊伍開好，號碼 ${team.code}`);
    },
    onError: (error) => toast.error(errText(error, "開不到隊伍")),
  });
  const update = useMutation({
    mutationFn: () =>
      updateTeamFn({ data: { clerkPin: ADMIN_PIN, code: viewed!.code, name: editName.trim(), memberTabIds: editPicked } }),
    onSuccess: (team) => {
      refresh();
      setPanel(null);
      setViewed(team);
      toast.success("隊伍已更新");
    },
    onError: (error) => toast.error(errText(error, "更新不到")),
  });
  const remove = useMutation({
    mutationFn: (code: string) => deleteTeamFn({ data: { clerkPin: ADMIN_PIN, code } }),
    onSuccess: () => {
      refresh();
      setPanel(null);
      setViewed(null);
      toast.success("隊伍已刪");
    },
    onError: (error) => toast.error(errText(error, "刪不到")),
  });
  const restTeam = useMutation({
    mutationFn: (code: string) => restTeamFn({ data: { clerkPin: ADMIN_PIN, code } }),
    onSuccess: (result) => {
      setStatOverride({});
      refresh();
      const ok = result.rested.filter((r) => r.ok).length;
      if (ok === result.rested.length) toast.success(`全隊休息完成（${ok} 人）`);
      else toast.error(`休息 ${ok}/${result.rested.length} 人，有人休息失敗`);
    },
    onError: (error) => toast.error(errText(error, "休息不到")),
  });
  const openCreate = (code = "") => {
    setCreateName(""); setFormCode(code); setCreatePicked([]); setCreateFind("");
    setPanel("create");
  };
  const openEdit = () => {
    if (!viewed) return;
    setEditName(viewed.name); setEditPicked(viewed.memberTabIds); setEditFind("");
    setPanel("edit");
  };
  const closePanel = () => {
    if (create.isPending || update.isPending) return;
    setPanel(null);
  };
  const openTeam = (code: string) => {
    view.mutate(code);
  };

  // Overlay 開住時鎖背景捲動 + Esc 關閉，名單留喺後面睇得到。
  useEffect(() => {
    if (!panel && !bagTabId && !unlockOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { closePanel(); setBagTabId(null); setUnlockOpen(false); } };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, bagTabId, unlockOpen, create.isPending, update.isPending]);

  const pickerFor = (
    picked: string[],
    setPicked: (updater: (prev: string[]) => string[]) => void,
    find: string,
    setFind: (value: string) => void,
  ) => (
    <div className="mt-1.5 flex min-h-0 flex-1 flex-col space-y-1.5">
      <div className="flex shrink-0 items-center gap-2">
        <input className="team-compact h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-[13px] outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30" placeholder="搜尋角色名或 ID" value={find}
          aria-label="搜尋角色名或 ID"
          onChange={(event) => setFind(event.target.value)} />
        <span className="shrink-0 text-xs text-muted">已揀 {picked.length} 人</span>
      </div>
      <ul className="visible-scroll grid min-h-0 flex-1 content-start gap-1 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {cards
          .filter((card) => {
            const needle = find.trim().toLowerCase();
            return !needle || card.name.toLowerCase().includes(needle) || card.tabId.toLowerCase().includes(needle);
          })
          .map((card) => {
            const on = picked.includes(card.tabId);
            return (
              <li key={card.tabId}>
                <button type="button" aria-pressed={on}
                  aria-label={`${on ? "移除" : "加入"} ${card.name}（${card.tabId}）`}
                  className={`team-compact flex h-9 w-full items-center gap-1.5 rounded-[var(--radius-sm)] border px-1.5 text-left ${on ? "border-fg bg-elevated" : "border-border"}`}
                  onClick={() => setPicked((prev) => (on ? prev.filter((id) => id !== card.tabId) : [...prev, card.tabId]))}>
                  <span className="relative size-7 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated">
                    <StickyPortrait id={card.tabId} src={card.portrait} fallback={card.name} className="size-7 object-cover object-top" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif text-[13px] leading-tight">{card.name}</span>
                    <span className="block truncate text-[11px] leading-tight text-muted">{card.tabId} · {card.occupation}</span>
                  </span>
                  <span className="shrink-0 text-[13px]">{on ? "✓" : "＋"}</span>
                </button>
              </li>
            );
          })}
      </ul>
    </div>
  );

  // 全隊一覽（只顯示，由現有隊員數值計出，唔改任何資料）
  const memberCards = (viewed?.memberTabIds ?? [])
    .map((tabId) => cardOf(tabId))
    .filter((card): card is HubCard => Boolean(card));
  const totals: { field: string; label: string; current: number; max: number | null }[] = [
    ...(["hp", "stress", "energy", "leadership"] as const).map((field) => ({
      field,
      label: field === "hp" ? "生命" : field === "stress" ? "壓力" : field === "energy" ? "能量" : "Tactic",
      current: memberCards.reduce((sum, card) => sum + (statOverride[`${card.tabId}:${field}`] ?? card[field]?.current ?? 0), 0),
      max: memberCards.reduce((sum, card) => sum + (card[field]?.max ?? 0), 0),
    })),
    {
      field: "morale",
      label: "Morale",
      current: memberCards.reduce((sum, card) => sum + (statOverride[`${card.tabId}:morale`] ?? card.morale ?? 0), 0),
      max: null,
    },
  ];

  const checksOf = (card: HubCard) => checkOverride[card.tabId] ?? [0, 1, 2, 3, 4].map((i) => Boolean(card.gmChecks?.[i]));
  const anyChecked = memberCards.some((card) => checksOf(card).some(Boolean));
  const clearAllChecks = async () => {
    const targets = memberCards.filter((card) => checksOf(card).some(Boolean));
    if (targets.length === 0 || clearingChecks) return;
    if (!window.confirm(`清除全隊 ${targets.length} 人嘅標記？`)) return;
    const empty = [false, false, false, false, false];
    setClearingChecks(true);
    setCheckOverride((prev) => ({ ...prev, ...Object.fromEntries(targets.map((card) => [card.tabId, empty])) }));
    const results = await Promise.allSettled(targets.map((card) => setChecks.mutateAsync({ tabId: card.tabId, checks: empty })));
    setClearingChecks(false);
    void queryClient.invalidateQueries({ queryKey: ["hub"] });
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) toast.error(`${failed} 人標記清不到`);
    else toast.success("全隊標記已清");
  };

  // 真餘額（getTeamRewardsFn）：抽獎／成長逐角色，優惠券賬號銀包＋角色舊餘額。
  const rewardOf = (tabId: string) => teamRewards.data?.members.find((row) => row.tabId === tabId);
  const rewardRows = (viewed?.memberTabIds ?? []).map((tabId) => rewardOf(tabId)).filter(Boolean);
  const teamDrawsLeft = rewardRows.length ? Math.min(...rewardRows.map((row) => row!.gachaDraws)) : null;
  const perMemberText = (values: number[], unit: string) => {
    if (!values.length) return "…";
    const lo = Math.min(...values); const hi = Math.max(...values);
    return lo === hi ? `${lo}${unit}` : `${lo}–${hi}${unit}`;
  };
  // 更衣室真數：抽獎池同後端 drawTeamGachaFn 同一 filter；目錄總數另計，唔寫死。
  const wardrobeAll = wardrobeRows.data ?? [];
  const wardrobePool = wardrobeAll.filter((row) => row.listed && row.ready && row.kind !== "背景" && row.unlock === "扭蛋");
  const wardrobeStarter = wardrobeAll.filter((row) => row.unlock === "新手").length;
  const openGrant = () => { setGrantTarget(""); setGrantGrowth(6); setGrantDraws(1); setGrantCoupons(0); setGrantPin(""); setGrantOpen(true); };
  const openGacha = () => { setGachaPool("all"); setGachaTarget(""); setGachaPrize(null); setGachaPhase("idle"); setGachaOpen(true); };
  const startDemo = (anim: GachaAnimId, label: string) => {
    setGachaAnimMode(anim); setGachaAnim(anim); setDemoLabel(label); setDemoPhase("shaking");
    window.setTimeout(() => setDemoPhase("revealed"), 1500);
  };

  const slimBtn = "team-compact h-7 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-fg px-3 text-[13px] text-bg transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";
  const slimGhost = "team-compact h-7 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-elevated px-2.5 text-[13px] transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40";

  return (
    <div className="mt-1 space-y-1.5 text-[13px]">
      {/* 單行工具列：號碼查看＋隊伍 chips＋開新隊＋而家隊伍名/狀態 */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-border px-2 py-1 xl:flex-nowrap">
        <span className="shrink-0 text-xs text-muted">隊伍</span>
        <input className="team-compact h-7 w-20 shrink-0 rounded-[var(--radius-sm)] border border-border bg-bg px-1 text-center font-serif text-sm tracking-[0.25em] outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30"
          placeholder="0001" value={lookup} aria-label="隊伍號碼（四位數字）"
          inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off"
          onChange={(event) => setLookup(event.target.value.replace(/\D/g, "").slice(0, 4))}
          onKeyDown={(event) => { if (event.key === "Enter" && lookup.trim()) openTeam(lookup.trim()); }} />
        <button type="button" className={slimBtn}
          disabled={!lookup.trim() || view.isPending}
          onClick={() => openTeam(lookup.trim())}>
          查看
        </button>
        <span aria-hidden className="hidden h-5 w-px shrink-0 bg-border sm:block" />
        {teams.isLoading ? <span className="text-xs text-muted">讀取隊伍…</span> : null}
        {teams.isError ? <span className="text-xs text-hp">隊伍載入失敗。</span> : null}
        {teams.data && teams.data.length > 0 ? (
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
            {teams.data.map((team) => (
              <button key={team.code} type="button"
                className={`team-compact h-7 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] border px-2 text-left text-xs transition-colors hover:border-fg/50 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none ${viewed?.code === team.code ? "border-fg bg-elevated" : "border-border"}`}
                onClick={() => { setLookup(team.code); openTeam(team.code); }}>
                <span className="font-serif text-[13px] tracking-widest">{team.code}</span>
                {team.name ? <span className="ml-1.5 inline-block max-w-24 truncate align-bottom">{team.name}</span> : null}
                <span className="ml-1.5 text-[11px] text-muted">{team.memberTabIds.length} 人 · {team.status}</span>
              </button>
            ))}
          </div>
        ) : teams.data ? (
          <span className="min-w-0 flex-1" />
        ) : (
          <span className="min-w-0 flex-1" />
        )}
        <button type="button" className={slimGhost} aria-haspopup="dialog"
          onClick={() => openCreate()}>
          ＋ 開新隊
        </button>
        {emptyCode && !viewed ? (
          <>
            <span className="shrink-0 rounded-full bg-elevated px-1.5 py-px text-[11px]">{emptyCode} 空隊伍</span>
            <button type="button" className={slimBtn} onClick={() => openCreate(emptyCode)}>建立呢隊</button>
          </>
        ) : null}
        {viewed ? (
          <>
            <span aria-hidden className="hidden h-5 w-px shrink-0 bg-border lg:block" />
            <span className="flex min-w-0 shrink items-baseline gap-1.5 xl:max-w-56">
              <span className="font-serif text-base leading-none tracking-[0.15em]">{viewed.code}</span>
              {viewed.name ? <span className="min-w-0 max-w-40 truncate font-serif text-[13px] xl:max-w-24">{viewed.name}</span> : null}
              <span className="shrink-0 rounded-full bg-elevated px-1.5 py-px text-[11px]">{viewed.status}</span>
              <span className="shrink-0 text-[11px] text-muted">{viewed.memberTabIds.length} 人</span>
            </span>
            <button type="button" className={slimGhost} aria-haspopup="dialog"
              onClick={() => openEdit()}>
              改隊員
            </button>
            <button type="button" className={slimGhost} disabled={viewed.memberTabIds.length === 0 || restTeam.isPending}
              onClick={() => { if (window.confirm(`全隊 ${viewed.memberTabIds.length} 人休息？生命／能量回滿、壓力清零。`)) restTeam.mutate(viewed.code); }}>
              {restTeam.isPending ? "休息中…" : "全隊休息"}
            </button>
            <button type="button" className={slimGhost} disabled={!anyChecked || clearingChecks}
              onClick={() => void clearAllChecks()}>
              {clearingChecks ? "清除中…" : "清全部標記"}
            </button>
            <button type="button" className={slimGhost} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
              onClick={() => { setUnlockPicked({}); setUnlockFind(""); setUnlockKind("全部"); setUnlockOpenKinds({}); setUnlockTab("wardrobe"); setUnlockOpen(true); }}>
              全隊解鎖
            </button>
            <button type="button" className={slimGhost} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
              onClick={openGrant}>
              派獎
            </button>
            <button type="button" className={slimGhost} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
              onClick={openGacha}>
              抽獎
            </button>
            <button type="button" className={`${slimGhost} text-hp`} disabled={remove.isPending}
              onClick={() => { if (window.confirm(`刪除隊伍 ${viewed.code}？`)) remove.mutate(viewed.code); }}>
              刪隊伍
            </button>
          </>
        ) : null}
      </div>

      {viewed ? (
        <div>
          {/* 隊員 3 列 × 2 行卡格全闊（6 人一屏全見）；強制背景/特效喺場景頁。 */}
          <section className="flex min-w-0 flex-col rounded-[var(--radius-sm)] border border-border p-2">
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3 lg:[grid-auto-rows:minmax(336px,auto)]">
              {viewed.memberTabIds.length === 0 ? (
                <li className="flex items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-border p-4 text-xs text-muted sm:col-span-2 lg:col-span-3">呢隊未有隊員。</li>
              ) : null}
              {viewed.memberTabIds.map((tabId) => {
                const card = cardOf(tabId);
                const stats = card ? ([
                  { field: "hp" as const, label: "生命", res: card.hp, bar: "bg-hp" as string | null, showMax: true },
                  { field: "stress" as const, label: "壓力", res: card.stress, bar: "bg-stress" as string | null, showMax: true },
                  { field: "energy" as const, label: "能量", res: card.energy, bar: "bg-energy" as string | null, showMax: true },
                  { field: "leadership" as const, label: "Tactic", res: card.leadership ?? { current: 0, max: 0, label: "領導" }, bar: "bg-fg/60" as string | null, showMax: true },
                  // Morale 冇 max：99 只係 clamp 上限，唔顯示 /99，唔畫 bar。
                  { field: "morale" as const, label: "Morale", res: { current: card.morale ?? 0, max: 99, label: "Morale" }, bar: null, showMax: false },
                  // Morale 四軸：守法／自由／善良／邪惡，各自加減，預設 0。
                  { field: "moraleLawful" as const, label: "守法", res: { current: card.moraleAxes?.lawful ?? 0, max: 99, label: "守法" }, bar: null, showMax: false },
                  { field: "moraleFree" as const, label: "自由", res: { current: card.moraleAxes?.free ?? 0, max: 99, label: "自由" }, bar: null, showMax: false },
                  { field: "moraleGood" as const, label: "善良", res: { current: card.moraleAxes?.good ?? 0, max: 99, label: "善良" }, bar: null, showMax: false },
                  { field: "moraleEvil" as const, label: "邪惡", res: { current: card.moraleAxes?.evil ?? 0, max: 99, label: "邪惡" }, bar: null, showMax: false },
                ]) : [];
                return (
                  <li key={tabId} className="team-card flex min-h-0 flex-col justify-start gap-1.5 overflow-hidden rounded-[var(--radius-sm)] border border-border p-2">
                    <span className="flex min-w-0 items-center gap-2">
                    <Link to="/c/$id" params={{ id: tabId }} className="flex min-w-36 flex-1 items-center gap-2 rounded-[var(--radius-sm)] focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none lg:min-w-0" aria-label={`打開 ${card?.name ?? "角色"} 角色卡`}>
                      <span className="relative size-14 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated">
                        <StickyPortrait id={tabId} src={card?.portrait} fallback={card?.name ?? "?"} className="size-14 object-cover object-top" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="min-w-0 truncate font-serif text-sm leading-tight">{card?.name ?? "角色庫找不到"}</span>
                        </span>
                      </span>
                    </Link>
                    {card ? (
                      <button type="button" aria-haspopup="dialog" aria-label={`打開 ${card.name} 背包`}
                        className="team-compact h-8 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-elevated px-2.5 text-[13px] transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
                        onClick={() => setBagTabId(tabId)}>
                        背包 {(card.inventory?.items.length ?? 0) + (card.inventory?.weapons.length ?? 0) + (card.inventory?.armors.length ?? 0)} 件
                      </button>
                    ) : null}
                    </span>
                    {card ? (() => {
                      const checks = checkOverride[tabId] ?? [0, 1, 2, 3, 4].map((i) => Boolean(card.gmChecks?.[i]));
                      return (
                        <span className="flex items-center justify-end gap-1" role="group" aria-label={`${card.name} 手動標記`}>
                          {checks.map((on, index) => (
                            <label key={index} className="team-compact flex size-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-border transition-colors hover:border-fg/50 hover:bg-elevated has-[:checked]:border-fg has-[:checked]:bg-elevated has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg/40">
                              <input type="checkbox" className="size-4 cursor-pointer accent-current"
                                checked={on} aria-label={`${card.name} 標記 ${index + 1}`}
                                onChange={() => toggleCheck(tabId, checks, index)} />
                            </label>
                          ))}
                        </span>
                      );
                    })() : null}
                    <span className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                    {stats.map(({ field, label, res, bar, showMax }) => {
                      const key = `${tabId}:${field}`;
                      const current = statOverride[key] ?? res.current;
                      const busy = Boolean(statPending[key]);
                      const pct = res.max > 0 ? Math.max(0, Math.min(100, (current / res.max) * 100)) : 0;
                      return (
                        <span key={field} data-field={field} className={`team-stat flex min-w-0 flex-col justify-center gap-1 ${field === "morale" ? "col-span-2" : ""}`} aria-label={`${card?.name ?? "角色"} ${label}`}>
                          <span className={`grid min-w-0 items-center gap-0.5 min-[1440px]:gap-1 ${showMax ? "grid-cols-[1.875rem_1.125rem_minmax(1.5rem,1fr)_auto_1.125rem] min-[1440px]:grid-cols-[2.25rem_1.75rem_minmax(0,1fr)_auto_1.75rem]" : field === "morale" ? "grid-cols-[2.75rem_1.25rem_minmax(0,1fr)_auto_1.25rem] min-[1440px]:grid-cols-[2.75rem_1.75rem_minmax(0,1fr)_auto_1.75rem]" : "grid-cols-[1.875rem_1.125rem_minmax(1.5rem,1fr)_auto_1.125rem] min-[1440px]:grid-cols-[2.25rem_1.75rem_minmax(0,1fr)_auto_1.75rem]"}`}>
                            <span className="min-w-0 truncate text-[11px] text-muted">{label}</span>
                            <button type="button" aria-label={`${card?.name ?? "角色"} ${label}減一`} disabled={busy || current <= 0}
                              className="team-compact team-stat-control h-8 w-full min-w-0 rounded-[var(--radius-sm)] border border-border text-sm leading-none transition-colors hover:border-fg/50 hover:bg-elevated disabled:opacity-30"
                              onClick={() => setStat(tabId, field, current - 1, res.max)}>−</button>
                            <input key={`${key}:${current}`} type="number" inputMode="numeric" min={0} max={res.max}
                              defaultValue={current} disabled={busy || res.max <= 0} aria-label={`${card?.name ?? "角色"} ${label}數值`}
                              className="team-compact team-stat-control h-8 w-full min-w-0 rounded-[var(--radius-sm)] border border-border bg-bg px-0.5 text-center text-[13px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-fg/30 disabled:opacity-50"
                              onKeyDown={(event) => { const el = event.target as HTMLInputElement; if (event.key === "Enter") el.blur(); if (event.key === "Escape") { el.value = String(current); el.blur(); } }}
                              onBlur={(event) => { const raw = event.target.value.trim(); const v = Number(raw); const clamped = Math.max(0, Math.min(res.max, Math.round(v) || 0)); event.target.value = String(raw === "" || !Number.isFinite(v) ? current : clamped); if (raw !== "" && Number.isFinite(v) && clamped !== current) setStat(tabId, field, clamped, res.max); }} />
                            {showMax ? <span className="shrink-0 text-[11px] tabular-nums text-muted">/{res.max}</span> : <span aria-hidden />}
                            <button type="button" aria-label={`${card?.name ?? "角色"} ${label}加一`} disabled={busy || current >= res.max}
                              className="team-compact team-stat-control h-8 w-full min-w-0 rounded-[var(--radius-sm)] border border-border text-sm leading-none transition-colors hover:border-fg/50 hover:bg-elevated disabled:opacity-30"
                              onClick={() => setStat(tabId, field, current + 1, res.max)}>＋</button>
                          </span>
                          {bar ? (
                            <span aria-hidden className="block h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                              <span className={`block h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                            </span>
                          ) : null}
                        </span>
                      );
                    })}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-2 grid shrink-0 grid-cols-2 gap-1.5 xl:grid-cols-5">
              {totals.map((row) => (
                <span key={row.field} className="rounded-[var(--radius-sm)] bg-elevated px-3 py-2.5">
                  <span className="flex items-baseline justify-between tabular-nums">
                    <span className="text-xs text-muted">全隊{row.label}</span>
                    <span className="font-serif text-base leading-6">{row.current}{row.max != null ? <span className="text-xs text-muted">/{row.max}</span> : null}</span>
                  </span>
                  {row.max != null ? (
                    <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-bg">
                      <span className={`block h-full rounded-full ${row.field === "hp" ? "bg-hp" : row.field === "stress" ? "bg-stress" : row.field === "energy" ? "bg-energy" : "bg-fg/60"}`}
                        style={{ width: `${row.max > 0 ? Math.max(0, Math.min(100, (row.current / row.max) * 100)) : 0}%` }} />
                    </span>
                  ) : <span aria-hidden className="mt-1.5 block h-1.5" />}
                </span>
              ))}
            </div>
          </section>

          {/* 全隊解鎖區（隊伍頁展開，唔只對話框）：示範／全隊抽獎／五系列／動畫選擇／派獎餘額／更衣室組件 */}
          <section className="mt-1.5 rounded-[var(--radius-sm)] border border-border p-2" aria-label="全隊解鎖區">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-serif text-base leading-none">全隊解鎖</h3>
              <span className="text-xs text-muted">{viewed.code} · {viewed.memberTabIds.length} 人</span>
              <span className="min-w-0 flex-1" />
              <button type="button" className={slimGhost} disabled={viewed.memberTabIds.length === 0 || demoPhase === "shaking"}
                onClick={() => startDemo(gachaAnim, `示範抽獎 · ${GACHA_ANIMS.find((row) => row.id === gachaAnim)?.label ?? ""}`)}>
                示範抽獎
              </button>
              <button type="button" className={slimBtn} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
                onClick={openGacha}>
                全隊抽獎（剩 {teamRewards.isLoading ? "…" : teamRewards.isError ? "?" : teamDrawsLeft ?? 0} 次）
              </button>
              <button type="button" className={slimGhost} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
                onClick={() => { setUnlockPicked({}); setUnlockFind(""); setUnlockKind("全部"); setUnlockOpenKinds({}); setUnlockTab("wardrobe"); setUnlockOpen(true); }}>
                揀物品解鎖
              </button>
            </div>
            <p className="mt-1 text-[11px] text-muted">剩餘次數以全隊最少一位嘅抽獎次數計；示範／試播只播動畫，唔派獎、唔扣次數。</p>

            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="五系列抽獎">
              {["學生", "靈探", "快速應變", "邊防軍", "貴族"].map((label) => {
                const row = SERIES_GACHA_ANIMS.find((item) => item.label === label)!;
                const animLabel = GACHA_ANIMS.find((item) => item.id === row.anim)?.label;
                return (
                  <button key={row.label} type="button" aria-pressed={gachaAnimMode === row.anim}
                    className={`team-compact h-8 shrink-0 rounded-full px-3 text-[13px] ${gachaAnimMode === row.anim ? "bg-fg text-bg" : "bg-elevated"}`}
                    onClick={() => { setGachaAnimMode(row.anim); setGachaAnim(row.anim); }}>
                    {row.label}{row.no}·{animLabel}
                  </button>
                );
              })}
              <button type="button" className={slimGhost} disabled={demoPhase === "shaking"}
                onClick={() => startDemo("portal", "學生系列·探險試播")}>
                學生系列·探險試播
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="動畫選擇">
              <span className="text-xs text-muted">動畫選擇</span>
              {GACHA_ANIMS.map((row) => (
                <button key={row.id} type="button" aria-pressed={gachaAnimMode === row.id}
                  className={`team-compact h-8 shrink-0 rounded-full px-3 text-[13px] ${gachaAnimMode === row.id ? "bg-fg text-bg" : "bg-elevated"}`}
                  onClick={() => { setGachaAnimMode(row.id); setGachaAnim(row.id); }}>
                  {"①②③④⑤"[row.no - 1]}{row.label}
                </button>
              ))}
            </div>

            {demoPhase !== "idle" ? (
              <div className="mt-2 max-w-md">
                <GachaStage variant={gachaAnim} phase={demoPhase} rarity="SR">
                  <span className="gacha-rays" aria-hidden />
                  <span className="gacha-rarity">示範</span>
                  <span className="gacha-fx-mark">✦</span>
                  <strong>{demoLabel}</strong>
                </GachaStage>
                <button type="button" className={`${slimGhost} mt-1.5`} disabled={demoPhase === "shaking"}
                  onClick={() => setDemoPhase("idle")}>
                  收起試播
                </button>
              </div>
            ) : null}

            <details className="mt-2 rounded-[var(--radius-sm)] border border-border">
              <summary className="team-compact flex min-h-10 cursor-pointer flex-wrap items-center gap-1.5 px-2.5 text-[13px]">
                <span className="font-serif text-sm">派次數／券／成長點</span>
                <span className="text-xs text-muted">
                  {teamRewards.isLoading ? "讀取餘額…" : teamRewards.isError ? "餘額載入失敗" :
                    `抽獎每人 ${perMemberText(rewardRows.map((row) => row!.gachaDraws), " 次")} · 優惠券每人 $${perMemberText(rewardRows.map((row) => row!.couponBalance), "")} · 成長點每人 ${perMemberText(rewardRows.map((row) => row!.growthPoints), "")}`}
                </span>
                <span className="min-w-0 flex-1" />
                <span aria-hidden className="text-xs text-muted">展開 ⌄</span>
              </summary>
              <div className="border-t border-border p-2">
                <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                  {viewed.memberTabIds.map((tabId) => {
                    const row = rewardOf(tabId);
                    return (
                      <li key={tabId} className="flex flex-wrap items-baseline gap-x-2 rounded-[var(--radius-sm)] bg-elevated px-2.5 py-2 text-[13px]">
                        <span className="min-w-0 flex-1 truncate font-serif">{cardOf(tabId)?.name ?? tabId}</span>
                        <span className="tabular-nums text-xs text-muted">
                          抽獎 {row ? `${row.gachaDraws} 次` : "…"} · 優惠券 {row ? `$${row.couponBalance}` : "…"} · 成長點 {row ? row.growthPoints : "…"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" className={`${slimBtn} mt-2`} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
                  onClick={openGrant}>
                  派獎（次數／優惠券／成長點）
                </button>
              </div>
            </details>

            <details className="mt-1.5 rounded-[var(--radius-sm)] border border-border">
              <summary className="team-compact flex min-h-10 cursor-pointer flex-wrap items-center gap-1.5 px-2.5 text-[13px]">
                <span className="font-serif text-sm">更衣室組件 {wardrobeRows.isLoading ? "…" : wardrobePool.length} 件</span>
                <span className="text-xs text-muted">抽獎池（已上架扭蛋件）</span>
                <span className="min-w-0 flex-1" />
                <span aria-hidden className="text-xs text-muted">展開 ⌄</span>
              </summary>
              <div className="border-t border-border p-2 text-[13px]">
                {wardrobeRows.isLoading ? <p className="text-muted">讀取更衣室…</p> : wardrobeRows.isError ? <p className="text-hp">更衣室載入失敗。</p> : (
                  <>
                    <p className="text-xs text-muted">
                      目錄共 {wardrobeAll.length} 件；抽獎池 {wardrobePool.length} 件；新手件 {wardrobeStarter} 件唔入池
                      {wardrobeAll.length - wardrobePool.length - wardrobeStarter > 0 ? `；其餘 ${wardrobeAll.length - wardrobePool.length - wardrobeStarter} 件未上架／未就緒／背景唔入池` : ""}。
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[...new Set(wardrobePool.map((row) => row.kind))].map((kind) => (
                        <span key={kind} className="rounded-full bg-elevated px-2.5 py-1 text-xs">
                          {kind} {wardrobePool.filter((row) => row.kind === kind).length} 件
                        </span>
                      ))}
                    </div>
                  </>
                )}
                <button type="button" className={`${slimBtn} mt-2`} disabled={viewed.memberTabIds.length === 0} aria-haspopup="dialog"
                  onClick={() => { setUnlockPicked({}); setUnlockFind(""); setUnlockKind("全部"); setUnlockOpenKinds({}); setUnlockTab("wardrobe"); setUnlockOpen(true); }}>
                  全隊解鎖更衣室組件
                </button>
              </div>
            </details>
          </section>

        </div>
      ) : null}

      {bagTabId && cardOf(bagTabId) ? (() => {
        const bagCard = cardOf(bagTabId)!;
        const inv = bagCard.inventory ?? { items: [], weapons: [], armors: [] };
        const empty = inv.items.length === 0 && inv.weapons.length === 0 && inv.armors.length === 0;
        const section = (title: string, rows: { name: string; detail: string }[]) => (
          <section className="mt-3">
            <h4 className="text-xs text-muted">{title}</h4>
            {rows.length === 0 ? (
              <p className="mt-1 text-[13px] text-muted">無</p>
            ) : (
              <ul className="mt-1 divide-y divide-border">
                {rows.map((row, index) => (
                  <li key={`${row.name}-${index}`} className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate font-serif text-[13px]">{row.name}</span>
                    {row.detail ? <span className="shrink-0 text-[11px] text-muted">{row.detail}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
        return (
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
            role="dialog" aria-modal="true" aria-label={`${bagCard.name} 背包`}
            onClick={() => setBagTabId(null)}>
            <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[var(--radius-sm)] border border-border bg-bg p-3 shadow-2xl sm:rounded-[var(--radius-sm)]"
              onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1 truncate font-serif text-base leading-none">{bagCard.name} · 背包</h3>
                <button type="button" aria-label="關閉背包" autoFocus
                  className="team-compact flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-sm transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
                  onClick={() => setBagTabId(null)}>✕</button>
              </div>
              {empty ? (
                <p className="mt-4 rounded-[var(--radius-sm)] border border-dashed border-border p-4 text-center text-[13px] text-muted">背包係空嘅。</p>
              ) : (
                <>
                  {section("武器", inv.weapons)}
                  {section("防具", inv.armors)}
                  {section("物品", inv.items.map((name) => ({ name, detail: "" })))}
                </>
              )}
            </div>
          </div>
        );
      })() : null}




      {grantOpen && viewed ? (
        <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
          role="dialog" aria-modal="true" aria-label={`派獎 ${viewed.code}`}
          onClick={() => { if (!grantRewards.isPending) { setGrantPin(""); setGrantOpen(false); } }}>
          <div className="w-full max-w-md rounded-t-[var(--radius-sm)] border border-border bg-bg p-3 shadow-2xl sm:rounded-[var(--radius-sm)]"
            onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-1.5">
              <h3 className="font-serif text-base leading-none">派獎</h3>
              <span className="text-xs text-muted">{viewed.code}</span>
              <span className="min-w-0 flex-1" />
              <button type="button" aria-label="關閉" disabled={grantRewards.isPending}
                className="team-compact flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-40"
                onClick={() => setGrantOpen(false)}>✕</button>
            </div>
            <select aria-label="派獎對象" value={grantTarget}
              className="team-compact mt-3 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm outline-none focus-visible:border-fg"
              onChange={(event) => setGrantTarget(event.target.value)}>
              <option value="">全隊（{viewed.memberTabIds.length} 人）</option>
              {viewed.memberTabIds.map((tabId) => (
                <option key={tabId} value={tabId}>{cardOf(tabId)?.name ?? tabId}</option>
              ))}
            </select>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <label className="text-[13px]">通關成長點
                <input type="number" min={-99} max={99} value={grantGrowth} aria-label="通關成長點"
                  className="team-compact mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base outline-none focus-visible:border-fg"
                  onChange={(event) => setGrantGrowth(Math.max(-99, Math.min(99, Math.round(Number(event.target.value) || 0))))} />
              </label>
              <label className="text-[13px]">抽獎次數
                <input type="number" min={-99} max={99} value={grantDraws} aria-label="抽獎次數"
                  className="team-compact mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base outline-none focus-visible:border-fg"
                  onChange={(event) => setGrantDraws(Math.max(-99, Math.min(99, Math.round(Number(event.target.value) || 0))))} />
              </label>
              <label className="text-[13px]">優惠券（$）
                <input type="number" min={-999} max={999} value={grantCoupons} aria-label="優惠券金額"
                  className="team-compact mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base outline-none focus-visible:border-fg"
                  onChange={(event) => setGrantCoupons(Math.max(-999, Math.min(999, Math.round(Number(event.target.value) || 0))))} />
              </label>
            </div>
            <input type="password" inputMode="numeric" autoComplete="off" value={grantPin} aria-label="GM 密碼" placeholder="GM 密碼"
              className="team-compact mt-2 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base tracking-[0.3em] outline-none focus-visible:border-fg"
              onChange={(event) => setGrantPin(event.target.value)} />
            <button type="button" disabled={grantRewards.isPending || !grantPin || (grantGrowth === 0 && grantDraws === 0 && grantCoupons === 0)}
              className="team-compact mt-2 h-11 w-full rounded-[var(--radius-sm)] bg-fg font-serif text-base text-bg disabled:opacity-40"
              onClick={() => grantRewards.mutate()}>
              {grantRewards.isPending ? "派緊…" : "確認派獎"}
            </button>
          </div>
        </div>
      ) : null}

      {gachaOpen && viewed ? (
        <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
          role="dialog" aria-modal="true" aria-label={`抽獎 ${viewed.code}`}
          onClick={() => { if (gachaPhase !== "shaking") setGachaOpen(false); }}>
          <div className="w-full max-w-md rounded-t-[var(--radius-sm)] border border-border bg-bg p-3 shadow-2xl sm:rounded-[var(--radius-sm)]"
            onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-1.5">
              <h3 className="font-serif text-base leading-none">抽獎</h3>
              <span className="text-xs text-muted">{viewed.code}</span>
              <span className="min-w-0 flex-1" />
              <button type="button" aria-label="關閉" disabled={gachaPhase === "shaking"}
                className="team-compact flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-40"
                onClick={() => setGachaOpen(false)}>✕</button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {([["all", "全部"], ["wardrobe", "更衣室"], ["theme", "Theme"], ["fx", "特效"]] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={gachaPool === id} disabled={gachaPhase === "shaking"}
                  className={`team-compact h-8 shrink-0 rounded-full px-3 text-[13px] disabled:opacity-40 ${gachaPool === id ? "bg-fg text-bg" : "bg-elevated"}`}
                  onClick={() => setGachaPool(id)}>{label}</button>
              ))}
              <select aria-label="抽獎對象" value={gachaTarget} disabled={gachaPhase === "shaking"}
                className="team-compact h-8 min-w-28 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-[13px] outline-none focus-visible:border-fg disabled:opacity-40"
                onChange={(event) => { setGachaTarget(event.target.value); if (gachaAnimMode === "series") setGachaAnim(seriesGachaAnim(characterSeriesText(cardOf(event.target.value || viewed.memberTabIds[0] || "")))?.anim ?? "capsule"); }}>
                <option value="">全隊（{viewed.memberTabIds.length} 人）</option>
                {viewed.memberTabIds.map((tabId) => (
                  <option key={tabId} value={tabId}>{cardOf(tabId)?.name ?? tabId}</option>
                ))}
              </select>
            </div>
            <div className="mt-2"><GachaAnimationPicker mode={gachaAnimMode} seriesText={characterSeriesText(cardOf(gachaTarget || viewed.memberTabIds[0] || ""))} onChange={(mode) => { setGachaAnimMode(mode); setGachaAnim((prev) => pickGachaAnim(mode, prev, characterSeriesText(cardOf(gachaTarget || viewed.memberTabIds[0] || "")))); }} disabled={gachaPhase === "shaking"} /></div>
            <div className="mt-2">
              <GachaStage variant={gachaAnim} phase={gachaPhase} rarity={gachaPrize?.rarity}>
                {gachaPrize ? (<>
                  <span className="gacha-rays" aria-hidden />
                  <span className="gacha-rarity">{gachaPrize.rarity}</span>
                  {gachaPrize.src ? <img src={gachaPrize.src} alt="" /> : gachaPrize.swatch.length ? (
                    <span className="gacha-swatch" style={{ background: `linear-gradient(135deg, ${gachaPrize.swatch[0]} 0 55%, ${gachaPrize.swatch[1]} 55% 82%, ${gachaPrize.swatch[2]} 82%)` }} />
                  ) : <span className="gacha-fx-mark">✦</span>}
                  <strong>{gachaPrize.label}</strong>
                </>) : null}
              </GachaStage>
            </div>
            <button type="button" disabled={gachaPhase === "shaking" || drawGacha.isPending}
              className="team-compact mt-3 h-11 w-full rounded-[var(--radius-sm)] bg-fg font-serif text-base text-bg disabled:opacity-40"
              onClick={startGacha}>
              {gachaPhase === "shaking" ? "抽獎中…" : gachaPhase === "revealed" ? "再抽" : "抽獎"}
            </button>
          </div>
        </div>
      ) : null}

      {unlockOpen && viewed ? (() => {
        const needle = unlockFind.trim().toLowerCase();
        const kinds = ["全部", ...new Set((wardrobeRows.data ?? []).map((row) => row.kind))];
        const rows = (wardrobeRows.data ?? []).filter((row) =>
          (unlockKind === "全部" || row.kind === unlockKind) &&
          (!needle || `${row.name} ${row.kind} ${row.unlock}`.toLowerCase().includes(needle)));
        const toggle = (id: string, label: string) =>
          setUnlockPicked((prev) => { const next = { ...prev }; if (id in next) delete next[id]; else next[id] = label; return next; });
        const pickedCount = Object.keys(unlockPicked).length;
        return (
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
            role="dialog" aria-modal="true" aria-label={`全隊解鎖 ${viewed.code}`}
            onClick={() => { if (!unlockTeam.isPending) setUnlockOpen(false); }}>
            <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col rounded-t-[var(--radius-sm)] border border-border bg-bg p-3 shadow-2xl sm:rounded-[var(--radius-sm)]"
              onClick={(event) => event.stopPropagation()}>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <h3 className="font-serif text-base leading-none">全隊解鎖</h3>
                <span className="text-xs text-muted">{viewed.code} · {viewed.memberTabIds.length} 人</span>
                <span className="min-w-0 flex-1" />
                {([["wardrobe", "更衣室"], ["theme", "Theme"], ["fx", "特效"]] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={unlockTab === id}
                    className={`team-compact h-8 shrink-0 rounded-full px-3 text-[13px] ${unlockTab === id ? "bg-fg text-bg" : "bg-elevated"}`}
                    onClick={() => setUnlockTab(id)}>{label}</button>
                ))}
                <button type="button" aria-label="關閉" disabled={unlockTeam.isPending}
                  className="team-compact flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-40"
                  onClick={() => setUnlockOpen(false)}>✕</button>
              </div>
              {unlockTab === "wardrobe" ? (
                <>
                  <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1.5">
                    <input className="team-compact h-8 min-w-40 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-[13px] outline-none focus-visible:border-fg"
                      placeholder="搜尋物品" aria-label="搜尋物品" value={unlockFind}
                      onChange={(event) => setUnlockFind(event.target.value)} />
                    {kinds.map((kind) => (
                      <button key={kind} type="button" aria-pressed={unlockKind === kind}
                        className={`team-compact h-8 shrink-0 rounded-full px-2.5 text-xs ${unlockKind === kind ? "bg-fg text-bg" : "bg-elevated"}`}
                        onClick={() => { setUnlockKind(kind); if (kind !== "全部") setUnlockOpenKinds((prev) => ({ ...prev, [kind]: true })); }}>{kind}</button>
                    ))}
                  </div>
                  {wardrobeRows.isLoading ? <p className="mt-3 text-[13px] text-muted">讀取更衣室…</p> : null}
                  {wardrobeRows.isError ? <p className="mt-3 text-[13px] text-hp">更衣室載入失敗。</p> : null}
                  <div className="visible-scroll mt-2 min-h-0 flex-1 overflow-y-auto pr-1">
                    {kinds.slice(1).map((kind) => {
                      const kindRows = rows.filter((row) => row.kind === kind);
                      if (kindRows.length === 0) return null;
                      const expanded = unlockOpenKinds[kind] ?? Boolean(needle);
                      const pickedInKind = kindRows.filter((row) => row.id in unlockPicked).length;
                      return (
                        <section key={kind} className="mb-1.5 rounded-[var(--radius-sm)] border border-border">
                          <button type="button" aria-expanded={expanded}
                            className="team-compact flex h-10 w-full items-center gap-2 px-2.5 text-left transition-colors hover:bg-elevated focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none"
                            onClick={() => setUnlockOpenKinds((prev) => ({ ...prev, [kind]: !expanded }))}>
                            <span className="font-serif text-sm">{kind}</span>
                            <span className="text-[11px] text-muted">{kindRows.length} 件{pickedInKind ? ` · 已揀 ${pickedInKind}` : ""}</span>
                            <span className="min-w-0 flex-1" />
                            <span aria-hidden className="text-xs text-muted">{expanded ? "收起 ⌃" : "展開 ⌄"}</span>
                          </button>
                          {expanded ? (
                            <ul className="grid grid-cols-3 content-start gap-1.5 p-1.5 pt-0 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-10">
                              {kindRows.map((row) => {
                      const on = row.id in unlockPicked;
                      return (
                        <li key={row.id}>
                          <button type="button" aria-pressed={on} aria-label={`${on ? "取消" : "揀"} ${row.name}`}
                            className={`w-full overflow-hidden rounded-[var(--radius-sm)] border text-left ${on ? "border-fg ring-2 ring-fg/40" : "border-border"}`}
                            onClick={() => toggle(row.id, row.name)}>
                            <span className="relative block aspect-[3/4] bg-elevated">
                              <img src={row.src || wardrobePath(row.id, true, row.updatedAt)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                              {on ? <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-fg text-[11px] text-bg">✓</span> : null}
                            </span>
                            <span className="block truncate px-1.5 pt-1 font-serif text-xs leading-tight">{row.name}</span>
                            <span className="block truncate px-1.5 pb-1 text-[11px] leading-tight text-muted">{row.kind} · {row.gender}{row.listed ? "" : " · 已下架"}</span>
                          </button>
                        </li>
                      );
                              })}
                            </ul>
                          ) : null}
                        </section>
                      );
                    })}
                  </div>
                  {!wardrobeRows.isLoading && rows.length === 0 ? <p className="mt-3 text-[13px] text-muted">無符合物品。</p> : null}
                </>
              ) : unlockTab === "theme" ? (
                <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {THEMES.filter((item) => item.id !== "ink").map((item) => {
                    const id = `theme:${item.id}`; const on = id in unlockPicked;
                    return (
                      <li key={item.id}>
                        <button type="button" aria-pressed={on}
                          className={`w-full overflow-hidden rounded-[var(--radius-sm)] border text-left ${on ? "border-fg ring-2 ring-fg/40" : "border-border"}`}
                          onClick={() => toggle(id, `Theme ${item.label}`)}>
                          <span className="flex h-14 items-end px-2 pb-1 font-serif text-base" style={{ background: item.swatch[0], color: item.swatch[2] }}>瓦倫卡{on ? " ✓" : ""}</span>
                          <span className="block px-2 py-1.5 text-[13px]">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DRESS_FX.map((item) => {
                    const id = `fx:${item.id}`; const on = id in unlockPicked;
                    return (
                      <button key={item.id} type="button" aria-pressed={on}
                        className={`team-compact h-9 rounded-[var(--radius-sm)] px-3 text-[13px] ${on ? "bg-fg text-bg" : "bg-elevated"}`}
                        onClick={() => toggle(id, `特效 ${item.label}`)}>{item.label}{on ? " ✓" : ""}</button>
                    );
                  })}
                </div>
              )}
              <div className="mt-2 flex shrink-0 items-center gap-1.5 border-t border-border pt-2">
                <span className="min-w-0 flex-1 truncate text-xs text-muted">
                  已揀 {pickedCount}/60 樣{pickedCount > 60 ? "（太多，最多 60）" : ""}{pickedCount ? `：${Object.values(unlockPicked).join("、")}` : ""}
                </span>
                <button type="button" className="team-compact h-8 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-[13px] disabled:opacity-40"
                  disabled={unlockTeam.isPending} onClick={() => setUnlockOpen(false)}>取消</button>
                <button type="button" className="team-compact h-8 shrink-0 rounded-[var(--radius-sm)] bg-fg px-4 text-[13px] text-bg disabled:opacity-40"
                  disabled={pickedCount === 0 || pickedCount > 60 || unlockTeam.isPending}
                  onClick={() => { if (window.confirm(`為全隊 ${viewed.memberTabIds.length} 人解鎖 ${pickedCount} 樣？`)) unlockTeam.mutate(); }}>
                  {unlockTeam.isPending ? "解鎖中…" : `全隊解鎖（${pickedCount}）`}
                </button>
              </div>
            </div>
          </div>
        );
      })() : null}

      {panel ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
          role="dialog" aria-modal="true" aria-label={panel === "create" ? "開新隊伍" : `改隊員 ${viewed?.code ?? ""} ${viewed?.name ?? ""}`}
          onClick={closePanel}>
          <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col rounded-t-[var(--radius-sm)] border border-border bg-bg p-3 shadow-2xl sm:rounded-[var(--radius-sm)]"
            onClick={(event) => event.stopPropagation()}>
            <div className="flex shrink-0 items-center gap-2">
              <h3 className="font-serif text-base leading-none">{panel === "create" ? "開新隊伍" : "改隊員"}</h3>
              {panel === "edit" && viewed ? (
                <span className="min-w-0 truncate text-xs text-muted">
                  <span className="font-serif tracking-[0.15em]">{viewed.code}</span>
                  {viewed.name ? ` · ${viewed.name}` : ""} · 而家 {viewed.memberTabIds.length} 人
                </span>
              ) : (
                <span className="min-w-0 flex-1" />
              )}
              <span className="min-w-0 flex-1" />
              <button type="button" aria-label="關閉" disabled={create.isPending || update.isPending}
                className="team-compact flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-elevated text-sm transition-colors hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-fg/40 focus-visible:outline-none disabled:opacity-40"
                onClick={closePanel}>✕</button>
            </div>
            <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1.5">
              <input className="team-compact h-8 min-w-40 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-[13px] outline-none focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30" placeholder="隊名" maxLength={40}
                aria-label="隊名" autoFocus
                value={panel === "create" ? createName : editName}
                onChange={(event) => (panel === "create" ? setCreateName(event.target.value) : setEditName(event.target.value))} />
              {panel === "create" ? (
                <input className="team-compact h-8 w-64 max-w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-[13px] outline-none focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30" placeholder="隊伍號碼（四位數字）" value={formCode}
                  inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" aria-label="隊伍號碼（四位數字）"
                  onChange={(event) => setFormCode(event.target.value.replace(/\D/g, "").slice(0, 4))} />
              ) : null}
            </div>
            {panel === "create"
              ? pickerFor(createPicked, setCreatePicked, createFind, setCreateFind)
              : pickerFor(editPicked, setEditPicked, editFind, setEditFind)}
            <div className="mt-2 flex shrink-0 items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                已揀 {panel === "create" ? createPicked.length : editPicked.length} 人
              </span>
              <button type="button" className="team-compact h-8 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-elevated px-3 text-[13px] disabled:opacity-40"
                disabled={create.isPending || update.isPending} onClick={closePanel}>取消</button>
              {panel === "create" ? (
                <button type="button" className="team-compact h-8 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-fg px-4 text-[13px] text-bg disabled:opacity-40"
                  disabled={createPicked.length === 0 || create.isPending} onClick={() => create.mutate()}>
                  開隊伍（{createPicked.length} 人）
                </button>
              ) : (
                <button type="button" className="team-compact h-8 shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] bg-fg px-4 text-[13px] text-bg disabled:opacity-40"
                  disabled={editPicked.length === 0 || update.isPending} onClick={() => update.mutate()}>
                  儲存（{editPicked.length} 人）
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
