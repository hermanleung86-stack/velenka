import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_PIN, isAdminUnlocked } from "@/lib/admin-gate";
import { toast } from "sonner";
import {
  DRESS_NONE,
  DRESS_OPTIONS,
  DRESS_PARTS,
  dressName,
  emptyPick,
  isDressNone,
  type DressPartId,
  type DressPick,
} from "@/lib/sheet/dressing-catalog";
import {
  dressingStatusFn,
  listDressingLooksFn,
  startDressingJobFn,
  wearDressingLookFn,
} from "@/lib/sheet/dressing-room";

const GLYPH: Record<DressPartId, string> = {
  top: "M6 8h12l-1 12H7z",
  bottom: "M8 5h8l1 14H7z",
  shoes: "M4 14h16v3H4zM6 14c1-4 4-6 6-6",
  accessory: "M12 4a4 4 0 0 1 4 4c0 3-4 8-4 8s-4-5-4-8a4 4 0 0 1 4-4z",
  hair: "M8 12a4 4 0 0 1 8 0v6M8 12v7M16 12v7",
  expression: "M8 10h.01M16 10h.01M8 15c1.5 2 6.5 2 8 0",
  pose: "M12 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM8 20l4-8 4 8M9 11h6",
};

function PartMark({ part }: { part: DressPartId }) {
  return (
    <svg viewBox="0 0 24 24" className="size-10" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <path d={GLYPH[part]} />
    </svg>
  );
}

export function DressingRoom({ id, onClose }: { id: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ["dressing-status"], queryFn: () => dressingStatusFn() });
  const looks = useQuery({ queryKey: ["dressing-looks", id], queryFn: () => listDressingLooksFn({ data: { id } }) });
  const [screen, setScreen] = useState<"wardrobe" | "room">("wardrobe");
  const [pick, setPick] = useState<DressPick>(emptyPick);
  const [sending, setSending] = useState(false);
  const slots = looks.data ?? [];
  const empty = Math.max(0, 5 - slots.length);

  function choose(part: DressPartId, name: string) {
    setPick((current) => ({ ...current, [part]: current[part] === name && name !== DRESS_NONE ? DRESS_NONE : name }));
  }

  function clearPart(part: DressPartId) {
    setPick((current) => ({ ...current, [part]: DRESS_NONE }));
  }

  function clearSet() {
    setPick(emptyPick());
  }

  async function wear(lookId: string) {
    try {
      await wearDressingLookFn({ data: { id, lookId, clerkPin: isAdminUnlocked() ? ADMIN_PIN : "" } });
      window.location.href = `/card.html?v=66&id=${encodeURIComponent(id)}`;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "換不回去");
    }
  }

  async function confirm() {
    if (sending) return;
    setSending(true);
    try {
      const started = await startDressingJobFn({ data: { id, pick, clerkPin: isAdminUnlocked() ? ADMIN_PIN : "" } });
      void queryClient.invalidateQueries({ queryKey: ["dressing-looks", id] });
      window.location.href = `/card.html?v=66&id=${encodeURIComponent(id)}&dressJob=${encodeURIComponent(started.jobId)}`;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "沒有開始生成");
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-bg">
      <section className="flex h-dvh w-full flex-col" aria-label={screen === "wardrobe" ? "衣櫃" : "更衣室"}>
        <header className="flex items-center gap-2 px-3 py-3">
          <button type="button" onClick={screen === "room" ? () => setScreen("wardrobe") : onClose} className="h-11 rounded-[var(--radius-sm)] px-2 text-sm">
            {screen === "room" ? "衣櫃" : "返回"}
          </button>
          <h1 className="min-w-0 flex-1 font-serif text-2xl">{screen === "wardrobe" ? "衣櫃" : "更衣室"}</h1>
          {screen === "wardrobe" ? (
            <button type="button" onClick={() => setScreen("room")} className="h-11 rounded-[var(--radius-sm)] bg-accent px-3 text-sm text-accent-fg">
              更衣室
            </button>
          ) : null}
        </header>
        {status.data?.prototype ? (
          <p className="mx-3 mb-2 rounded-[var(--radius-sm)] bg-elevated px-3 py-2 text-xs leading-relaxed text-muted">
            原型：生圖尚未接通。確認生成不會換成預製圖，也不會扣費。
          </p>
        ) : (
          <p className="mx-3 mb-2 text-xs text-muted">每日最多 {status.data?.dailyCap ?? 8} 次。生成整張新圖，不會把衣服貼上去。</p>
        )}
        {screen === "wardrobe" ? (
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-6">
            {slots.map((slot) => (
              <article key={slot.id} className="flex gap-3 rounded-[var(--radius-sm)] border border-border p-2">
                <img src={slot.thumb} alt="" className="size-16 rounded-[var(--radius-sm)] bg-elevated object-cover object-top" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif text-lg">{slot.name}</p>
                  <p className="truncate text-xs text-muted">
                    {slot.parts ? DRESS_PARTS.map((part) => slot.parts?.[part.id]).filter(Boolean).join(" · ") : "已存造型"}
                  </p>
                  <p className="mt-1 text-xs">{slot.worn ? "穿著中" : "未穿"}</p>
                </div>
                <button type="button" onClick={() => void wear(slot.id)} className="h-11 self-center rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
                  換上
                </button>
              </article>
            ))}
            {Array.from({ length: empty }, (_, index) => (
              <article key={`empty-${index}`} className="rounded-[var(--radius-sm)] border border-dashed border-border px-3 py-4 text-sm text-muted">
                空槽 {slots.length + index + 1} / 5
              </article>
            ))}
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-36">
              {DRESS_PARTS.map((part) => (
                <section key={part.id} id={`dress-row-${part.id}`}>
                  <h2 className="kicker">{part.label}</h2>
                  <div className="mt-2 grid grid-cols-4 gap-2 lg:grid-cols-10">
                    {DRESS_OPTIONS[part.id].map((name) => {
                      const on = pick[part.id] === name;
                      const none = isDressNone(name);
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => choose(part.id, name)}
                          className={on ? "rounded-[var(--radius-sm)] bg-fg p-2 text-bg" : none ? "rounded-[var(--radius-sm)] border border-dashed border-border p-2 text-muted" : "rounded-[var(--radius-sm)] bg-elevated p-2"}
                        >
                          <span className="mx-auto grid size-12 place-items-center">
                            {none ? <span className="text-lg">—</span> : <PartMark part={part.id} />}
                          </span>
                          <span className="mt-1 block truncate text-[11px]">{name}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-bg/95 px-2 py-2 backdrop-blur">
              <div className="flex gap-1 overflow-x-auto">
                {DRESS_PARTS.map((part) => {
                  const none = isDressNone(pick[part.id]);
                  return (
                    <div key={part.id} className="relative w-16 shrink-0 text-center">
                      <button
                        type="button"
                        onClick={() => document.getElementById(`dress-row-${part.id}`)?.scrollIntoView({ block: "nearest" })}
                        className="w-full"
                      >
                        <span className="mx-auto grid size-10 place-items-center rounded-[var(--radius-sm)] bg-elevated">
                          <PartMark part={part.id} />
                        </span>
                        <span className="mt-0.5 block text-[10px] text-muted">{part.label}</span>
                        <span className={"block truncate text-[10px]" + (none ? " text-muted" : "")}>{pick[part.id]}</span>
                      </button>
                      {none ? null : (
                        <button
                          type="button"
                          aria-label={`取消${part.label}`}
                          onClick={() => clearPart(part.id)}
                          className="absolute right-0 top-0 grid size-4 place-items-center rounded-full bg-fg text-[10px] leading-none text-bg"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={clearSet}
                  className="w-16 shrink-0 text-center"
                >
                  <span className="mx-auto grid size-10 place-items-center rounded-[var(--radius-sm)] bg-elevated text-[10px]">套</span>
                  <span className="mt-0.5 block text-[10px] text-muted">套裝</span>
                  <span className={"block truncate text-[10px]" + (isDressNone(dressName(pick)) ? " text-muted" : "")}>{isDressNone(dressName(pick)) ? "不選" : dressName(pick)}</span>
                </button>
              </div>
              <button type="button" disabled={sending} onClick={() => void confirm()} className="mt-2 h-11 w-full rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-50">
                {sending ? "返回角色卡…" : "確認生成"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
