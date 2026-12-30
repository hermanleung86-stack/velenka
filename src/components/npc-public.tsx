import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NPC_PAGES, listNpcBondsFn, listNpcCardsFn, listNpcCopyFn, listNpcLevelsFn, listRelationOptionsFn, removeNpcBondFn, revealNpcFn, setNpcBondFn } from "@/lib/sheet/npcs";
import type { NpcCard, NpcLevelLabel, NpcSectionKey } from "@/lib/sheet/npc-db";
import { cn } from "@/lib/utils";
import { NPC_DEFAULT_PORTRAITS } from "@/lib/npc-portraits";

function Face({
  card,
  className,
}: {
  card: Pick<NpcCard, "id" | "name" | "portraitAt">;
  className?: string;
}) {
  const fallback = NPC_DEFAULT_PORTRAITS[card.id];
  if (!card.portraitAt && fallback) return <img src={fallback} alt="" className={cn("object-cover object-top", className)} />;
  if (!card.portraitAt) {
    return (
      <div className={cn("flex items-center justify-center bg-elevated font-serif text-lg text-muted", className)}>
        {card.name.trim().slice(0, 1) || "?"}
      </div>
    );
  }
  return (
    <img
      src={`/api/npc-portrait/${encodeURIComponent(card.id)}?v=${card.portraitAt}`}
      alt=""
      className={cn("object-cover object-top", className)}
    />
  );
}

function levelName(rows: NpcLevelLabel[] | undefined, level: number) {
  return rows?.find((row) => row.level === level)?.label ?? "";
}

export function NpcRead({
  tabId,
  npcId,
  onBack,
}: {
  tabId: string;
  npcId: string;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<(typeof NPC_PAGES)[number]["id"]>("face");
  const reveal = useQuery({
    queryKey: ["npc-reveal", tabId, npcId],
    queryFn: () => revealNpcFn({ data: { tabId, npcId } }),
  });
  const levels = useQuery({
    queryKey: ["npc-levels"],
    queryFn: () => listNpcLevelsFn(),
  });
  const copy = useQuery({
    queryKey: ["npc-copy"],
    queryFn: () => listNpcCopyFn(),
  });
  const data = reveal.data;
  const pages = NPC_PAGES.filter((page) => !page.gmOnly);
  const page = pages.find((item) => item.id === tab) ?? pages[0];

  return (
    <div>
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm text-muted">
        <ArrowLeft className="size-4" />
        返回角色卡
      </button>
      {reveal.isLoading ? (
        <p className="mt-6 text-sm text-muted">讀取中…</p>
      ) : !data ? (
        <p className="mt-6 text-sm text-muted">這段關係還沒建立。</p>
      ) : (
        <>
          <div className="mt-4 overflow-hidden rounded-[var(--radius-xl)] bg-elevated">
            <Face card={data.npc} className="aspect-[3/4] w-full object-cover object-top" />
          </div>
          <div className="mt-3">
            <p className="kicker">
              關係 {data.level}
              {levelName(levels.data, data.level) ? ` · ${levelName(levels.data, data.level)}` : ""}
            </p>
            <h2 className="mt-1 font-serif text-4xl leading-none tracking-tight">{data.npc.name}</h2>
            <p className="mt-2 text-sm text-muted">
              {[data.npc.occupation, data.npc.element, data.npc.age].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="-mx-4 mt-4 overflow-x-auto px-4">
            <div className="flex min-w-max gap-1">
              {pages.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "h-9 rounded-[var(--radius-xs)] border px-3 text-xs",
                    tab === item.id ? "border-fg bg-elevated text-fg" : "border-border text-muted",
                  )}
                >
                  {copy.data?.pages.find((row) => row.id === item.id)?.label ?? item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {page.sections.map((section) => {
              const open = data.open.includes(section.key as NpcSectionKey);
              const text = open ? String(data.npc[section.key] ?? "").trim() : "";
              const title = copy.data?.sections.find((row) => row.key === section.key)?.label ?? section.label;
              const need = data.need.find((row) => row.key === section.key)?.level ?? section.level;
              return (
                <article key={section.key} className="slip">
                  <p className="kicker">{title}</p>
                  {open ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                      {text || "還沒有記錄。"}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      ？？？
                      <span className="mt-1 block text-xs">關係 {need} 解鎖</span>
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function NpcBondList({ tabId, clerk }: { tabId: string; clerk: boolean }) {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    if (!openId) return;
    window.history.pushState({ velenkaNpc: openId }, "");
    const onPop = () => setOpenId(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [openId]);
  function closeNpc() {
    setOpenId(null);
    if (window.history.state?.velenkaNpc) window.history.back();
  }
  const [pick, setPick] = useState("");
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const levels = useQuery({
    queryKey: ["npc-levels"],
    queryFn: () => listNpcLevelsFn(),
  });
  const options = useQuery({
    queryKey: ["npc-options"],
    queryFn: () => listRelationOptionsFn(),
  });
  const cards = useQuery({
    queryKey: ["npc-cards"],
    queryFn: () => listNpcCardsFn(),
  });
  const bonds = useQuery({
    queryKey: ["npc-bonds", tabId],
    queryFn: () => listNpcBondsFn({ data: { tabId } }),
  });

  function apply(next: {
    npcId: string;
    level: number;
    optionId: string;
    backOptionId: string;
    myPhrase: "toward" | "belong";
    theirPhrase: "toward" | "belong";
    note: string;
  }[]) {
    queryClient.setQueryData(["npc-bonds", tabId], next);
    void queryClient.invalidateQueries({ queryKey: ["npc-reveal", tabId] });
  }

  const save = useMutation({
    mutationFn: (input: {
      npcId: string;
      level?: number;
      optionId?: string;
      backOptionId?: string;
      myPhrase?: string;
      theirPhrase?: string;
      note?: string;
    }) =>
      setNpcBondFn({
        data: {
          tabId,
          npcId: input.npcId,
          level: input.level,
          optionId: input.optionId,
          backOptionId: input.backOptionId,
          myPhrase: input.myPhrase,
          theirPhrase: input.theirPhrase,
          note: input.note,
        },
      }),
    onSuccess: (next) => {
      apply(next);
      setPick("");
    },
    onError: () => toast.error("關係沒有寫上"),
  });

  const remove = useMutation({
    mutationFn: (npcId: string) => removeNpcBondFn({ data: { tabId, npcId } }),
    onSuccess: apply,
    onError: () => toast.error("移除失敗"),
  });

  if (openId) {
    if (typeof document === "undefined") return null;
    return createPortal(
      <div className="fixed inset-0 z-[90] min-h-dvh overflow-y-auto bg-bg px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
        <NpcRead tabId={tabId} npcId={openId} onBack={closeNpc} />
      </div>,
      document.body,
    );
  }

  const known = new Map((cards.data ?? []).map((card) => [card.id, card]));
  const linked = new Set((bonds.data ?? []).map((row) => row.npcId));
  const spare = (cards.data ?? []).filter((card) => !linked.has(card.id) && card.name);

  return (
    <div className="space-y-3">
      {clerk ? (
        <div className="flex gap-2">
          <select
            value={pick}
            onChange={(event) => setPick(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
          >
            <option value="">選擇 NPC</option>
            {spare.map((card) => (
              <option key={card.id} value={card.id}>
                {card.name}
              </option>
            ))}
          </select>
          <Button type="button" disabled={!pick || save.isPending} onClick={() => save.mutate({ npcId: pick, level: 0 })}>
            加入
          </Button>
        </div>
      ) : null}
      {bonds.isLoading ? (
        <p className="text-sm text-muted">讀取關係中…</p>
      ) : (bonds.data ?? []).length === 0 ? (
        <p className="text-sm text-muted">{clerk ? "還沒加入 NPC。" : "還沒有 NPC 關係。"}</p>
      ) : (
        (bonds.data ?? []).map((bond) => {
          const card = known.get(bond.npcId);
          const option = (options.data ?? []).find((row) => row.id === bond.optionId);
          const back = (options.data ?? []).find((row) => row.id === bond.backOptionId);
          const openNote = noteOpen === bond.npcId;
          const choices = () => (
            <>
              <option value="">未選</option>
              {(options.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label}
                </option>
              ))}
            </>
          );
          return (
            <article key={bond.npcId} className="slip">
              <div className="flex items-center gap-3">
                <Face
                  card={{ id: bond.npcId, name: card?.name ?? "?", portraitAt: card?.portraitAt ?? 0 }}
                  className="aspect-[3/4] w-16 shrink-0 rounded-[var(--radius-xs)] object-cover object-top"
                />
                <button type="button" onClick={() => setOpenId(bond.npcId)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-serif text-lg leading-tight">{card?.name ?? "NPC"}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {bond.myPhrase === "belong" ? "我是他/她的" : "我對他/她"} {option?.label || "未選"}
                    {" · "}
                    {bond.theirPhrase === "belong" ? "他/她是我的" : "他/她對我"} {back?.label || "未選"}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {bond.level}
                    {levelName(levels.data, bond.level) ? ` ${levelName(levels.data, bond.level)}` : ""}
                  </span>
                </button>
              </div>
              {clerk ? (
                <div className="mt-3 space-y-2">
                  <label className="block">
                    <span className="flex flex-wrap gap-1">
                      {(
                        [
                          ["toward", "我對他/她"],
                          ["belong", "我是他/她的"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => save.mutate({ npcId: bond.npcId, myPhrase: id })}
                          className={cn(
                            "h-8 rounded-[var(--radius-xs)] border px-2 text-[11px]",
                            bond.myPhrase === id ? "border-fg bg-elevated text-fg" : "border-border text-muted",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </span>
                    <select
                      value={bond.optionId}
                      disabled={save.isPending}
                      onChange={(event) => save.mutate({ npcId: bond.npcId, optionId: event.target.value })}
                      className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
                    >
                      {choices()}
                    </select>
                  </label>
                  <label className="block">
                    <span className="flex flex-wrap gap-1">
                      {(
                        [
                          ["toward", "他/她對我"],
                          ["belong", "他/她是我的"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => save.mutate({ npcId: bond.npcId, theirPhrase: id })}
                          className={cn(
                            "h-8 rounded-[var(--radius-xs)] border px-2 text-[11px]",
                            bond.theirPhrase === id ? "border-fg bg-elevated text-fg" : "border-border text-muted",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </span>
                    <select
                      value={bond.backOptionId}
                      disabled={save.isPending}
                      onChange={(event) => save.mutate({ npcId: bond.npcId, backOptionId: event.target.value })}
                      className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
                    >
                      {choices()}
                    </select>
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={bond.level}
                      disabled={save.isPending}
                      onChange={(event) => save.mutate({ npcId: bond.npcId, level: Number(event.target.value) })}
                      className="h-10 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
                    >
                      {(levels.data ?? []).map((row) => (
                        <option key={row.level} value={row.level}>
                          {row.level} {row.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="h-10 px-2 text-xs text-muted"
                      onClick={() => remove.mutate(bond.npcId)}
                    >
                      移除
                    </button>
                  </div>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => setNoteOpen(openNote ? null : bond.npcId)}
                className="mt-3 text-xs text-muted"
              >
                {openNote ? "收起備註" : "備註"}
              </button>
              {openNote ? (
                clerk ? (
                  <textarea
                    value={notes[bond.npcId] ?? bond.note}
                    rows={3}
                    onChange={(event) => setNotes((prev) => ({ ...prev, [bond.npcId]: event.target.value }))}
                    onBlur={(event) => {
                      if (event.target.value !== bond.note) save.mutate({ npcId: bond.npcId, note: event.target.value });
                    }}
                    placeholder="備註"
                    className="mt-2 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-3 py-2 text-sm leading-relaxed"
                  />
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">{bond.note || "沒有備註。"}</p>
                )
              ) : null}
            </article>
          );
        })
      )}
    </div>
  );
}
