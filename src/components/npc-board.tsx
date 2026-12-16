import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import { JobBar } from "@/components/job-bar";
import {
  NPC_GROUPS,
  NPC_PAGES,
  addNpcFn,
  clearNpcPortraitFn,
  clearNpcFigureFn,
  deleteNpcFn,
  listNpcFiguresFn,
  listNpcLevelsFn,
  listNpcUnlockFn,
  listNpcsFn,
  saveNpcPortraitFn,
  saveNpcFigureFn,
  setNpcCopyFn,
  setNpcUnlockFn,
  updateNpcFn,
} from "@/lib/sheet/npcs";
import type { Npc, NpcPageId } from "@/lib/sheet/npc-db";
import { cutoutFlatScreen, cutoutFromSrc, fitBodyHeight, shrinkDataUrl, type JobProgress } from "@/lib/portrait-cutout";
import { generateNpcFigureFn } from "@/lib/sheet/figure-gen";
import { deleteNpcGiftFn, listNpcGiftsFn, saveNpcGiftFn, type NpcGift } from "@/lib/sheet/progress";
import { cn } from "@/lib/utils";

const EMPTY: Npc = {
  id: "",
  group: "老師",
  name: "",
  nameEn: "",
  code: "",
  element: "",
  occupation: "",
  age: "",
  strengths: "",
  look: "",
  desire: "",
  trauma: "",
  ability: "",
  beat: "",
  play: "",
  lines: "",
  secret: "",
  quote: "",
  portraitAt: 0,
  hideElement: false,
};

function NpcFace({
  npc,
  className,
}: {
  npc: Pick<Npc, "id" | "name" | "portraitAt">;
  className?: string;
}) {
  if (!npc.portraitAt) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-elevated font-serif text-xl text-muted",
          className,
        )}
      >
        {npc.name.trim().slice(0, 1) || "?"}
      </div>
    );
  }
  return (
    <img
      src={`/api/npc-portrait/${encodeURIComponent(npc.id)}?v=${npc.portraitAt}`}
      alt=""
      className={cn("object-contain object-bottom", className)}
    />
  );
}

function Line({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="kicker">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-11 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm text-fg"
      />
    </label>
  );
}

async function fileToCutout(file: File, onProgress?: JobProgress) {
  const url = URL.createObjectURL(file);
  try {
    return await cutoutFromSrc(url, 1000, onProgress);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function NpcPage({ npc, onBack }: { npc: Npc; onBack: () => void }) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<NpcPageId>("face");
  const [draft, setDraft] = useState<Npc>(npc);
  const [dirty, setDirty] = useState(false);
  const [cutProgress, setCutProgress] = useState(0);
  const [cutDetail, setCutDetail] = useState("去背");
  const [genKind, setGenKind] = useState<"" | "body" | "zoom">("");
  const figures = useQuery({ queryKey: ["npc-figures"], queryFn: () => listNpcFiguresFn() });
  const unlocks = useQuery({
    queryKey: ["npc-unlock"],
    queryFn: () => listNpcUnlockFn(),
  });
  const needOf = (key: string, fallback: number) =>
    unlocks.data?.find((row) => row.key === key)?.level ?? fallback;
  const labelOf = (key: string, fallback: string) =>
    unlocks.data?.find((row) => row.key === key)?.label ?? fallback;
  const pageLabel = (id: string, fallback: string) =>
    unlocks.data?.find((row) => row.pageId === id)?.page ?? fallback;

  function patch(next: Partial<Npc>) {
    setDraft((prev) => ({ ...prev, ...next }));
    setDirty(true);
  }

  function apply(next: Npc[]) {
    queryClient.setQueryData(["npcs"], next);
    const fresh = next.find((row) => row.id === npc.id);
    if (fresh) {
      setDraft(fresh);
      setDirty(false);
    }
  }

  const save = useMutation({
    mutationFn: () => updateNpcFn({ data: draft }),
    onSuccess: (next) => {
      apply(next);
      toast.success("已儲存");
    },
    onError: () => toast.error("儲存失敗"),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      setCutProgress(0.02);
      setCutDetail("讀取圖片");
      const data = await fileToCutout(file, (value, label) => {
        setCutProgress(value);
        if (label) setCutDetail(label);
      });
      return saveNpcPortraitFn({ data: { id: npc.id, data, mime: "image/png" } });
    },
    onSuccess: (next) => {
      queryClient.setQueryData(["npcs"], next);
      const fresh = next.find((row) => row.id === npc.id);
      if (fresh) setDraft((prev) => ({ ...prev, portraitAt: fresh.portraitAt }));
      toast.success("已更新頭像");
    },
    onError: () => toast.error("頭像太大或上傳失敗"),
  });

  const clearFace = useMutation({
    mutationFn: () => clearNpcPortraitFn({ data: { id: npc.id } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["npcs"], next);
      setDraft((prev) => ({ ...prev, portraitAt: 0 }));
      toast.success("已移除頭像");
    },
    onError: () => toast.error("移除頭像失敗"),
  });

  async function makeFigure(kind: "body" | "zoom") {
    if (!draft.portraitAt) {
      toast.error("先加上頭像");
      return;
    }
    const part = kind === "body" ? "全身" : "特寫";
    setGenKind(kind);
    setCutProgress(0.15);
    setCutDetail(`生成${part}`);
    try {
      const row = await generateNpcFigureFn({ data: { id: npc.id, kind } });
      setCutProgress(0.7);
      setCutDetail(`${part}去背`);
      const fetched = await fetch(row.url);
      if (!fetched.ok) throw new Error("讀不到生成圖");
      const blob = await fetched.blob();
      const raw = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("讀不到生成圖"));
        reader.readAsDataURL(blob);
      });
      let dataUrl = await cutoutFlatScreen(raw, 2048);
      if (kind === "body") dataUrl = await fitBodyHeight(dataUrl, row.heightCm || 170);
      dataUrl = await shrinkDataUrl(dataUrl);
      await saveNpcFigureFn({ data: { id: npc.id, kind, data: dataUrl, mime: "image/png" } });
      await queryClient.invalidateQueries({ queryKey: ["npc-figures"] });
      toast.success(`${part}已生成`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `${part}生成失敗`);
    } finally {
      setGenKind("");
    }
  }

  const remove = useMutation({
    mutationFn: () => deleteNpcFn({ data: { id: npc.id } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["npcs"], next);
      toast.success("已移除 NPC");
      onBack();
    },
    onError: () => toast.error("移除失敗"),
  });

  const page = NPC_PAGES.find((item) => item.id === tab) ?? NPC_PAGES[0];

  return (
    <section className="mt-6">
      <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm text-muted">
        <ArrowLeft className="size-4" />
        返回 NPC
      </button>
      <div className="mt-4 overflow-hidden rounded-[var(--radius-xl)] bg-elevated">
        <NpcFace npc={draft} className="aspect-[3/4] w-full bg-bg object-contain object-bottom" />
      </div>
      <div className="mt-3">
        <p className="kicker">{draft.code || draft.group}</p>
        <h2 className="mt-1 font-serif text-4xl leading-none tracking-tight">{draft.name || "未命名"}</h2>
        <p className="mt-2 text-sm text-muted">
          {[draft.occupation, draft.element, draft.age].filter(Boolean).join(" · ") || draft.group}
        </p>
      </div>
      <div className="-mx-5 mt-4 overflow-x-auto px-5">
        <div className="flex min-w-max gap-1">
          {NPC_PAGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "h-9 rounded-[var(--radius-xs)] border px-3 text-xs",
                tab === item.id ? "border-fg bg-elevated text-fg" : "border-border text-muted",
              )}
            >
              {pageLabel(item.id, item.label)}
            </button>
          ))}
        </div>
      </div>

      {tab === "face" ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
              {upload.isPending ? "去背中…" : draft.portraitAt ? "換頭像" : "加頭像"}
            </Button>
            {upload.isPending ? (
              <div className="basis-full">
                <JobBar label={cutDetail} value={cutProgress} />
              </div>
            ) : null}
            {draft.portraitAt ? (
              <Button type="button" variant="outline" disabled={clearFace.isPending} onClick={() => clearFace.mutate()}>
                移除頭像
              </Button>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) upload.mutate(file);
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["body", "全身"],
                ["zoom", "特寫"],
              ] as const
            ).map(([kind, label]) => {
              const at = figures.data?.find((row) => row.id === npc.id && row.kind === kind)?.at ?? 0;
              return (
                <div key={kind} className="space-y-2">
                  <div className="flex aspect-[3/4] items-end justify-center overflow-hidden rounded-[var(--radius-sm)] bg-bg">
                    {at ? (
                      <img
                        src={`/api/npc-portrait/${encodeURIComponent(npc.id)}?kind=${kind}&v=${at}`}
                        alt=""
                        className="h-full w-full object-contain object-bottom"
                      />
                    ) : (
                      <span className="pb-6 text-xs text-muted">還沒有{label}</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="flex-1" disabled={genKind !== ""} onClick={() => void makeFigure(kind)}>
                      {genKind === kind ? "生成中…" : `生成${label}`}
                    </Button>
                    {at ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={genKind !== ""}
                        onClick={() => {
                          void clearNpcFigureFn({ data: { id: npc.id, kind } }).then(() => {
                            void queryClient.invalidateQueries({ queryKey: ["npc-figures"] });
                          });
                        }}
                      >
                        移除
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          {genKind ? <JobBar label={cutDetail} value={cutProgress} /> : null}
          <div className="flex flex-wrap gap-1.5">
            {NPC_GROUPS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => patch({ group: item })}
                className={cn(
                  "h-8 rounded-[var(--radius-xs)] border px-2 text-[11px]",
                  draft.group === item ? "border-fg bg-elevated text-fg" : "border-border text-muted",
                )}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Line label="名字 · 關係 0" value={draft.name} onChange={(name) => patch({ name })} />
            <Line label="英文名" value={draft.nameEn} onChange={(nameEn) => patch({ nameEn })} />
            <Line label="術系" value={draft.element} onChange={(element) => patch({ element })} />
            <label className="flex items-end pb-1">
              <button
                type="button"
                onClick={() => patch({ hideElement: !draft.hideElement })}
                className={cn(
                  "h-11 w-full rounded-[var(--radius-xs)] border px-2 text-xs",
                  draft.hideElement ? "border-fg bg-elevated text-fg" : "border-border text-muted",
                )}
              >
                {draft.hideElement ? "術系已對玩家隱藏" : "對玩家隱藏術系"}
              </button>
            </label>
            <Line label="職業" value={draft.occupation} onChange={(occupation) => patch({ occupation })} />
            <Line label="年齡" value={draft.age} onChange={(age) => patch({ age })} />
            <Line label="編號" value={draft.code} onChange={(code) => patch({ code })} />
          </div>
        </div>
      ) : null}
      <div className="mt-4 space-y-3">
        {page.sections.map((section) => (
          <label key={section.key} className="block">
            <span className="kicker">
              {labelOf(section.key, section.label)}
              {section.level >= 99 ? " · 玩家不可見" : ` · 關係 ${needOf(section.key, section.level)}`}
            </span>
            <textarea
              value={String(draft[section.key] ?? "")}
              rows={section.key === "secret" ? 12 : 6}
              onChange={(event) => patch({ [section.key]: event.target.value })}
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-3 py-3 text-sm leading-relaxed text-fg"
            />
          </label>
        ))}
      </div>

      <GiftBox npcId={npc.id} />

      <div className="mt-4 flex gap-2">
        <Button type="button" disabled={save.isPending || !draft.name.trim()} onClick={() => save.mutate()}>
          {save.isPending ? "儲存中…" : dirty ? "儲存修改" : "已儲存"}
        </Button>
        <Button type="button" variant="outline" disabled={remove.isPending} onClick={() => remove.mutate()}>
          <Trash2 className="size-4" />
          移除
        </Button>
      </div>
    </section>
  );
}

function GiftBox({ npcId }: { npcId: string }) {
  const queryClient = useQueryClient();
  const gifts = useQuery({ queryKey: ["npc-gifts"], queryFn: () => listNpcGiftsFn() });
  const npcs = useQuery({ queryKey: ["npcs"], queryFn: () => listNpcsFn() });
  const mine = (gifts.data ?? []).filter((row) => row.npcId === npcId);
  const [draft, setDraft] = useState<NpcGift>({
    id: "",
    npcId,
    minLevel: 1,
    kind: "item",
    payload: "",
    chance: 50,
  });

  function apply(next: NpcGift[]) {
    queryClient.setQueryData(["npc-gifts"], next);
    setDraft({ id: "", npcId, minLevel: 1, kind: "item", payload: "", chance: 50 });
  }

  const save = useMutation({
    mutationFn: () => saveNpcGiftFn({ data: { ...draft, npcId, id: draft.id || undefined } }),
    onSuccess: (next) => {
      apply(next);
      toast.success("已記下禮物");
    },
    onError: () => toast.error("禮物沒有寫入"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteNpcGiftFn({ data: { id } }),
    onSuccess: (next) => apply(next),
  });

  return (
    <div className="mt-4 rounded-[var(--radius-sm)] border border-border p-3">
      <p className="kicker">升級禮物</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">關係夠了，每次升級行動結束後，這個 NPC 最多送 1 個。介紹會幫玩家和新 NPC 建立認識。</p>
      <ul className="mt-2 space-y-1">
        {mine.map((gift) => (
          <li key={gift.id} className="flex items-center justify-between gap-2 text-sm">
            <button type="button" onClick={() => setDraft(gift)} className="min-w-0 flex-1 truncate text-left">
              {gift.minLevel} 級 · {gift.kind === "cash" ? "現金" : gift.kind === "intro" ? "介紹" : "物品"} {gift.payload} · {gift.chance}%
            </button>
            <button type="button" onClick={() => remove.mutate(gift.id)} className="text-xs text-muted">
              移除
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          關係等級
          <input
            type="number"
            min={-8}
            max={8}
            value={draft.minLevel}
            onChange={(event) => setDraft((row) => ({ ...row, minLevel: Number(event.target.value) }))}
            className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm text-fg"
          />
        </label>
        <label className="text-xs text-muted">
          機率 %
          <input
            type="number"
            min={0}
            max={100}
            value={draft.chance}
            onChange={(event) => setDraft((row) => ({ ...row, chance: Number(event.target.value) }))}
            className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm text-fg"
          />
        </label>
        <label className="col-span-2 text-xs text-muted">
          種類
          <select
            value={draft.kind}
            onChange={(event) => setDraft((row) => ({ ...row, kind: event.target.value as NpcGift["kind"] }))}
            className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm text-fg"
          >
            <option value="item">物品</option>
            <option value="cash">現金</option>
            <option value="intro">介紹 NPC</option>
          </select>
        </label>
        {draft.kind === "intro" ? (
          <label className="col-span-2 text-xs text-muted">
            介紹誰
            <select
              value={draft.payload}
              onChange={(event) => setDraft((row) => ({ ...row, payload: event.target.value }))}
              className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm text-fg"
            >
              <option value="">選擇</option>
              {(npcs.data ?? [])
                .filter((row) => row.id !== npcId)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </select>
          </label>
        ) : (
          <label className="col-span-2 text-xs text-muted">
            {draft.kind === "cash" ? "金額" : "物品"}
            <input
              value={draft.payload}
              onChange={(event) => setDraft((row) => ({ ...row, payload: event.target.value }))}
              className="mt-1 h-10 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm text-fg"
            />
          </label>
        )}
      </div>
      <button
        type="button"
        disabled={save.isPending || !draft.payload.trim()}
        onClick={() => save.mutate()}
        className="mt-3 h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40"
      >
        {draft.id ? "更新禮物" : "加入禮物"}
      </button>
    </div>
  );
}

function UnlockRules() {
  const queryClient = useQueryClient();
  const unlocks = useQuery({
    queryKey: ["npc-unlock"],
    queryFn: () => listNpcUnlockFn(),
  });
  const levels = useQuery({
    queryKey: ["npc-levels"],
    queryFn: () => listNpcLevelsFn(),
  });
  const save = useMutation({
    mutationFn: (input: { key: string; level: number }) => setNpcUnlockFn({ data: input }),
    onSuccess: (next) => {
      queryClient.setQueryData(["npc-unlock"], next);
      void queryClient.invalidateQueries({ queryKey: ["npc-reveal"] });
      toast.success("已更新解鎖");
    },
    onError: () => toast.error("解鎖沒有寫上"),
  });
  const rows = unlocks.data ?? [];
  const scale = levels.data ?? [];
  const [titles, setTitles] = useState<Record<string, string>>({});
  const rename = useMutation({
    mutationFn: (input: { key: string; label: string }) => setNpcCopyFn({ data: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["npc-unlock"] });
      void queryClient.invalidateQueries({ queryKey: ["npc-copy"] });
      toast.success("已更新標題");
    },
    onError: () => toast.error("標題沒有寫上"),
  });
  function titleInput(storageKey: string, value: string) {
    return (
      <input
        value={titles[storageKey] ?? value}
        onChange={(event) => setTitles((prev) => ({ ...prev, [storageKey]: event.target.value }))}
        onBlur={(event) => {
          const next = event.currentTarget.value.trim();
          if (next !== value) rename.mutate({ key: storageKey, label: next });
        }}
        className="h-8 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
      />
    );
  }
  return (
    <div className="panel mt-4 space-y-3 p-3">
      <div>
        <p className="kicker">整體解鎖</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          標題可以直接改。關係達到該等級就看得到。秘密永遠不給玩家。
        </p>
      </div>
      {unlocks.isLoading ? <p className="text-sm text-muted">讀取中…</p> : null}
      {NPC_PAGES.map((page) => {
        const pageRow = rows.find((item) => item.pageId === page.id);
        const pageLabel = pageRow?.page ?? page.label;
        return (
          <div key={page.id}>
            <div className="flex items-center gap-2">
              {titleInput(`page:${page.id}`, pageLabel)}
            </div>
            <div className="mt-2 space-y-2">
              {page.sections.map((section) => {
                const row = rows.find((item) => item.key === section.key);
                const level = row?.level ?? section.level;
                const fixed = row?.fixed ?? section.level >= 99;
                const label = row?.label ?? section.label;
                return (
                  <div key={section.key} className="flex items-center gap-2">
                    {titleInput(`section:${section.key}`, label)}
                    {fixed ? (
                      <span className="shrink-0 text-xs text-muted">玩家不可見</span>
                    ) : (
                      <select
                        value={level}
                        disabled={save.isPending}
                        onChange={(event) => save.mutate({ key: section.key, level: Number(event.target.value) })}
                        className="h-8 w-36 shrink-0 rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm"
                      >
                        {scale.map((item) => (
                          <option key={item.level} value={item.level}>
                            {item.level} {item.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RenameUpload({
  dataUrl,
  onCancel,
  onSaved,
}: {
  dataUrl: string;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [occupation, setOccupation] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("先填名字");
      return;
    }
    setSaving(true);
    try {
      const before = new Set(
        ((queryClient.getQueryData(["npcs"]) as Npc[] | undefined) ?? []).map((row) => row.id),
      );
      const createdList = await addNpcFn({
        data: { name: trimmed, occupation: occupation.trim(), group: "其他" },
      });
      const created = createdList.find((row) => !before.has(row.id));
      if (!created) throw new Error("新增失敗");
      const withFace = await saveNpcPortraitFn({
        data: { id: created.id, data: dataUrl, mime: "image/png" },
      });
      queryClient.setQueryData(["npcs"], withFace);
      toast.success("已存去背圖");
      onSaved(created.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "儲存失敗");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-6">
      <button type="button" onClick={onCancel} className="flex items-center gap-2 text-sm text-muted">
        <ArrowLeft className="size-4" />
        返回
      </button>
      <p className="kicker mt-4">為圖片改名字</p>
      <h2 className="mt-1 font-serif text-2xl">這張是誰</h2>
      <div className="mt-4 overflow-hidden rounded-[var(--radius-xl)] bg-elevated">
        <img src={dataUrl} alt="" className="mx-auto aspect-[3/4] w-full object-contain object-bottom" />
      </div>
      <label className="mt-4 block">
        <span className="kicker">名字</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 h-11 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-3 text-sm"
        />
      </label>
      <label className="mt-3 block">
        <span className="kicker">職業資料夾</span>
        <input
          value={occupation}
          onChange={(event) => setOccupation(event.target.value)}
          placeholder="例如 教師"
          className="mt-1 h-11 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-3 text-sm"
        />
      </label>
      <Button type="button" className="mt-4 w-full" disabled={saving} onClick={() => void save()}>
        {saving ? "儲存中…" : "儲存"}
      </Button>
    </section>
  );
}

export function NpcBoard() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<string>("老師");
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<string | null>(null);
  const [cutting, setCutting] = useState(false);
  const [cutProgress, setCutProgress] = useState(0);
  const [cutDetail, setCutDetail] = useState("去背");
  const npcs = useQuery({
    queryKey: ["npcs"],
    queryFn: () => listNpcsFn(),
  });

  const add = useMutation({
    mutationFn: () =>
      addNpcFn({
        data: { name, group: filter === "全部" ? "老師" : filter },
      }),
    onSuccess: (next) => {
      const prev = new Set((npcs.data ?? []).map((row) => row.id));
      queryClient.setQueryData(["npcs"], next);
      const created = next.find((row) => !prev.has(row.id));
      setName("");
      if (created) setOpenId(created.id);
      toast.success("已新增 NPC");
    },
    onError: () => toast.error("新增 NPC 失敗"),
  });

  const rows = (npcs.data ?? []).filter((row) => filter === "全部" || row.group === filter);
  const open = (npcs.data ?? []).find((row) => row.id === openId);
  if (upload) {
    return (
      <RenameUpload
        dataUrl={upload}
        onCancel={() => setUpload(null)}
        onSaved={(id) => {
          setUpload(null);
          setOpenId(id);
        }}
      />
    );
  }
  if (open) return <NpcPage key={open.id} npc={open} onBack={() => setOpenId(null)} />;

  return (
    <FoldSection title="人物卡" className="mt-8">
      <p className="kicker">NPC</p>
      <p className="text-sm text-muted">點名字進入頁面。解鎖等級對所有 NPC 一起生效。</p>
      <UnlockRules />
      <div className="mt-4 flex flex-wrap gap-1.5">
        {["全部", ...NPC_GROUPS].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={cn(
              "h-9 rounded-[var(--radius-xs)] border px-2 text-xs",
              filter === item ? "border-fg bg-elevated text-fg" : "border-border text-muted",
            )}
          >
            {item}
          </button>
        ))}
      </div>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) add.mutate();
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="新 NPC 名字"
          className="h-11 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-border bg-bg px-3 text-sm"
        />
        <Button type="submit" disabled={add.isPending || !name.trim()}>
          <Plus className="size-4" />
          新增
        </Button>
        <Button type="button" variant="outline" disabled={cutting} onClick={() => fileRef.current?.click()}>
          {cutting ? "去背中…" : "上載圖片"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setCutting(true);
            setCutProgress(0.02);
            setCutDetail("讀取圖片");
            void fileToCutout(file, (value, label) => {
              setCutProgress(value);
              if (label) setCutDetail(label);
            })
              .then((dataUrl) => setUpload(dataUrl))
              .catch((error: Error) => toast.error(error.message || "去背失敗"))
              .finally(() => setCutting(false));
          }}
        />
      </form>
      {cutting ? (
        <div className="mt-3">
          <JobBar label={cutDetail} value={cutProgress} />
        </div>
      ) : null}
      {npcs.isLoading ? (
        <p className="mt-4 text-sm text-subtle">讀取 NPC 中…</p>
      ) : npcs.isError ? (
        <p className="mt-4 text-sm text-hp">NPC 讀取失敗。</p>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">這個分類還沒有人。</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.map((npc) => (
            <li key={npc.id}>
              <button
                type="button"
                onClick={() => setOpenId(npc.id)}
                className="panel flex w-full items-center gap-3 px-3 py-2 text-left"
              >
                <NpcFace npc={npc} className="size-12 shrink-0 rounded-[var(--radius-xs)]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate font-serif text-lg leading-tight">{npc.name}</span>
                    {npc.code ? <span className="kicker shrink-0">{npc.code}</span> : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {[npc.group, npc.occupation, npc.element].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </FoldSection>
  );
}
