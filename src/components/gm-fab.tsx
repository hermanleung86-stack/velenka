import { useEffect, useLayoutEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil } from "lucide-react";
import { toast } from "sonner";
import { setAdminChrome } from "@/lib/admin-gate";
import { amIGmFn } from "@/lib/sheet/access";
import { AdminLock } from "@/components/admin-lock";
import { setGmEditFn, setSurfaceFn, type GameRules } from "@/lib/sheet/rules";
import { updateMissionFn } from "@/lib/sheet/missions";
import { readSurfaceCache, useGmEdit, writeSurfaceCache } from "@/components/gm-line";
import { copyKey, paintSurface } from "@/lib/surface-paint";
import { readViewAs, writeViewAs, useViewAs, type ViewAs } from "@/lib/view-as";
import { cn } from "@/lib/utils";

type Ask = {
  id?: string;
  copyKey?: string;
  mission?: string;
  field?: string;
  text: string;
  go: () => void;
};

const SIZES = [
  ["", "原"],
  ["sm", "小"],
  ["md", "中"],
  ["lg", "大"],
  ["xl", "特大"],
] as const;

function hostOf(target: HTMLElement) {
  if (target.closest("[data-gm-ui], input, textarea, select, svg")) return null;
  const host = target.closest("p, span, h1, h2, h3, h4, label, li, button, a") as HTMLElement | null;
  if (!host || host.closest("[data-gm-ui]")) return null;
  const origin = (host.dataset.gmOrigin || host.innerText || "").trim().replace(/\s+/g, " ");
  if (!origin || origin.length > 160) return null;
  if (/^[\d./+\-−]+$/.test(origin)) return null;
  return { host, origin };
}

export function GmFab() {
  const { on, clerk, rules } = useGmEdit();
  const viewAs = useViewAs();
  const onHub = useRouterState({ select: (state) => state.location.pathname.startsWith("/hub") });
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [draft, setDraft] = useState("");
  const [size, setSize] = useState("");
  const [editing, setEditing] = useState(false);
  const [lock, setLock] = useState(false);

  useEffect(() => {
    let stop = false;
    void amIGmFn()
      .then((row) => {
        if (!stop) setAdminChrome(row.gm);
      })
      .catch(() => {
        if (!stop) setAdminChrome(false);
      });
    return () => {
      stop = true;
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.querySelector(".desk-body");
    if (!root) return;
    const surface = { ...readSurfaceCache(), ...(rules?.surface ?? {}) };
    let lock = false;
    const paint = () => {
      if (lock) return;
      lock = true;
      paintSurface(root, surface);
      lock = false;
    };
    paint();
    const observer = new MutationObserver(() => {
      if (lock) return;
      paint();
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [rules?.surface, on]);

  useEffect(() => {
    if (!on) return;
    let skip = false;
    function onClick(event: MouseEvent) {
      if (skip) {
        skip = false;
        return;
      }
      const target = event.target as HTMLElement | null;
      if (!target || target.closest("[data-gm-ui]")) return;
      if (target.closest("input, textarea, select")) return;
      if (target.closest("[data-gm-skip]")) return;
      const anchor = target.closest("a") as HTMLAnchorElement | null;
      const line = target.closest("[data-gm-id]") as HTMLElement | null;
      const field = target.closest("[data-gm-field]") as HTMLElement | null;
      const picked = hostOf(target);
      const button = picked?.host.closest("button, a") as HTMLElement | null;
      if (!button && field?.dataset.gmMission && field.dataset.gmField) {
        event.preventDefault();
        event.stopPropagation();
        setDraft(field.dataset.gmValue || "");
        setSize("");
        setEditing(true);
        setAsk({
          mission: field.dataset.gmMission,
          field: field.dataset.gmField,
          text: (field.innerText || "").trim(),
          go: () => {},
        });
        return;
      }
      if (!picked) return;
      event.preventDefault();
      event.stopPropagation();
      const origin = picked.origin;
      if (!picked.host.dataset.gmOrigin) picked.host.dataset.gmOrigin = origin;
      const key = copyKey(picked.host, picked.host.dataset.gmOrigin || origin);
      const surface = { ...readSurfaceCache(), ...(rules?.surface ?? {}) };
      setDraft(surface[key] || origin);
      setSize(surface[`${key}@s`] || "");
      setEditing(!button);
      setAsk({
        id: picked.host.dataset.gmId,
        copyKey: key,
        mission: field?.dataset.gmMission || button?.dataset.gmMission,
        field: field?.dataset.gmField || button?.dataset.gmField,
        text: origin,
        go: () => {
          skip = true;
          if (anchor?.href) anchor.click();
          else button?.click();
        },
      });
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [on, rules?.surface]);

  async function toggle() {
    setBusy(true);
    try {
      const next = await setGmEditFn({ data: { on: !rules?.gmEdit, clerkPin: "" } });
      queryClient.setQueryData(["game-rules"], next);
    } catch {
      toast.error("沒有保存");
    } finally {
      setBusy(false);
    }
  }

  function remember(key: string, value: string) {
    const cache = { ...readSurfaceCache() };
    const nextValue = value.trim();
    if (nextValue) cache[key] = nextValue;
    else delete cache[key];
    writeSurfaceCache(cache);
    queryClient.setQueryData(["game-rules"], (prev: GameRules | undefined) =>
      prev ? { ...prev, surface: { ...prev.surface, ...cache } } : prev,
    );
  }

  async function saveCopy() {
    if (!ask?.copyKey) return;
    const key = ask.copyKey;
    try {
      remember(key, draft);
      remember(`${key}@s`, size);
      const next = await setSurfaceFn({ data: { key, value: draft.trim(), clerkPin: "" } });
      queryClient.setQueryData(["game-rules"], next);
      writeSurfaceCache(next.surface);
      if (size) {
        const sized = await setSurfaceFn({ data: { key: `${key}@s`, value: size, clerkPin: "" } });
        queryClient.setQueryData(["game-rules"], sized);
        writeSurfaceCache(sized.surface);
      } else {
        const cleared = await setSurfaceFn({ data: { key: `${key}@s`, value: "", clerkPin: "" } });
        queryClient.setQueryData(["game-rules"], cleared);
        writeSurfaceCache(cleared.surface);
      }
      toast.success("已改字");
      setAsk(null);
    } catch {
      toast.error("沒有保存");
    }
  }

  async function saveField() {
    if (!ask?.mission || !ask.field) return;
    const value = draft.trim();
    const field = ask.field;
    try {
      const next =
        field === "title"
          ? await updateMissionFn({ data: { id: ask.mission, title: value } })
          : field === "detail"
            ? await updateMissionFn({ data: { id: ask.mission, detail: value } })
            : await updateMissionFn({
                data: {
                  id: ask.mission,
                  card: {
                    missionType: field === "missionType" ? value : undefined,
                    headcount: field === "headcount" ? value : undefined,
                    duration: field === "duration" ? value : undefined,
                    requirement: field === "requirement" ? value : undefined,
                    difficulty: field === "difficulty" ? value : undefined,
                  },
                },
              });
      queryClient.setQueryData(["missions"], next);
      toast.success("已保存");
      setAsk(null);
    } catch {
      toast.error("沒有保存");
    }
  }

  function cycleView() {
    const order: ViewAs[] = ["off", "owner", "guest"];
    const next = order[(order.indexOf(readViewAs()) + 1) % order.length] ?? "off";
    writeViewAs(next);
  }

  const viewLabel = viewAs === "owner" ? "主人" : viewAs === "guest" ? "訪客" : "GM";
  const editBottom = onHub ? "1rem" : "calc(5.75rem + env(safe-area-inset-bottom))";
  const viewBottom = onHub ? "4.25rem" : "calc(9.25rem + env(safe-area-inset-bottom))";

  return (
    <>
      {clerk ? (
      <button
        type="button"
        data-gm-ui=""
        aria-pressed={viewAs !== "off"}
        aria-label="切換玩家視角"
        onClick={cycleView}
        style={{ bottom: viewBottom }}
        className={cn(
          "fixed left-3 z-[200] flex h-11 items-center gap-1 rounded-full border border-border px-3 shadow-lg",
          viewAs === "off" ? "bg-surface text-fg" : "bg-accent text-accent-fg",
        )}
      >
        <Eye className="size-4" />
        <span className="text-sm">{viewLabel}</span>
      </button>
      ) : null}
      <button
        type="button"
        data-gm-ui=""
        aria-pressed={on}
        aria-label={clerk ? (on ? "關閉 GM 編輯" : "打開 GM 編輯") : "管理員解鎖"}
        disabled={busy}
        onClick={() => {
          if (!clerk) {
            setLock(true);
            return;
          }
          void toggle();
        }}
        style={{ bottom: editBottom }}
        className={cn(
          "fixed left-3 z-[200] flex h-11 items-center justify-center gap-1 rounded-full px-3 shadow-lg",
          on ? "bg-fg text-bg" : "border border-border bg-surface text-fg",
        )}
      >
        <Pencil className="size-4" />
        <span className="text-sm">{on ? "編輯開" : "編輯"}</span>
      </button>
      {lock ? (
        <AdminLock
          onUnlock={() => setLock(false)}
          onCancel={() => setLock(false)}
        />
      ) : null}
      {clerk ? (
        <p data-gm-ui="" className="fixed bottom-4 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-accent px-3 py-1 text-xs text-accent-fg">
          {viewAs === "owner" ? "現在是角色主人看到的畫面" : viewAs === "guest" ? "現在是訪客看到的畫面" : "現在是 GM 看到的畫面"}
        </p>
      ) : null}
      {ask ? (
        <div data-gm-ui="" className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <article className="w-full max-w-sm rounded-[var(--radius-sm)] bg-bg px-3 py-3 shadow-lg">
            <p className="font-serif text-lg">{ask.mission && ask.field ? "改這一項" : editing || ask.copyKey ? "改這段文字" : "這個位置有動作"}</p>
            <p className="mt-1 text-sm text-muted">
              {ask.mission && ask.field ? "保存後，主頁和後台的這份任務都會改。" : "同一句字會一起改。也可以改大小。"}
            </p>
            {editing || (ask.mission && ask.field) || ask.copyKey ? (
              <textarea
                value={draft}
                rows={ask.field === "detail" ? 5 : 3}
                onChange={(event) => setDraft(event.target.value.slice(0, 400))}
                className="mt-3 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2 text-sm outline-none"
              />
            ) : null}
            {ask.copyKey ? (
              <div className="mt-2 flex gap-1">
                {SIZES.map(([id, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSize(id)}
                    className={cn(
                      "h-9 flex-1 rounded-[var(--radius-sm)] text-sm",
                      size === id ? "bg-fg text-bg" : "bg-elevated text-muted",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            {ask.mission && ask.field ? (
              <button type="button" onClick={() => void saveField()} className="mt-3 h-11 w-full rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg">
                保存
              </button>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => void saveCopy()} className="h-11 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg">
                  保存文字
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const go = ask.go;
                    setAsk(null);
                    go();
                  }}
                  className="h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg"
                >
                  照舊打開
                </button>
              </div>
            )}
            <button type="button" onClick={() => setAsk(null)} className="mt-2 h-10 w-full text-sm text-muted">
              取消
            </button>
          </article>
        </div>
      ) : null}
    </>
  );
}
