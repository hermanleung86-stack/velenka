import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { gmEditCharacterFn, loadCharacterFn } from "@/lib/sheet/server";
import type { Character } from "@/lib/sheet/types";

// GM 改玩家角色（角色庫）：同玩家卡同一條儲存路徑，只改下面欄位，
// 其他資料（裝備、物品、關係、更衣室等）原封不動。儲存寫操作紀錄。

const inputCls =
  "h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30";
const numCls =
  "h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-sm tabular-nums outline-none transition-colors hover:border-fg/40 focus-visible:border-fg focus-visible:ring-2 focus-visible:ring-fg/30";

type Draft = {
  name: string;
  occupation: string;
  affiliation: string;
  origin: string;
  tags: string;
  hp: { current: number; max: number };
  energy: { current: number; max: number };
  stress: { current: number; max: number };
  attributes: Array<{ name: string; value: number; skillName: string; skillValue: number }>;
};

function draftOf(character: Character): Draft {
  return {
    name: character.name,
    occupation: character.occupation,
    affiliation: character.affiliation,
    origin: character.origin,
    tags: character.tags.join("、"),
    hp: { current: character.hp.current, max: character.hp.max },
    energy: { current: character.energy.current, max: character.energy.max },
    stress: { current: character.stress.current, max: character.stress.max },
    attributes: character.attributes.map((block) => ({
      name: block.name,
      value: block.value,
      skillName: block.skillName,
      skillValue: block.skillValue,
    })),
  };
}

export function GmCharacterEditor({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const character = useQuery({
    queryKey: ["gm-edit-character", tabId],
    queryFn: () => loadCharacterFn({ data: { id: tabId } }),
  });
  const [draft, setDraft] = useState<Draft | null>(null);

  const seededFor = useRef<string>("");
  useEffect(() => {
    // 只 seed 一次，背景 refetch 唔好洗走未儲存嘅編輯。
    if (character.data && seededFor.current !== tabId) {
      seededFor.current = tabId;
      setDraft(draftOf(character.data));
    }
  }, [character.data, tabId]);

  const save = useMutation({
    mutationFn: () =>
      gmEditCharacterFn({
        data: {
          clerkPin: ADMIN_PIN,
          id: tabId,
          name: draft!.name.trim(),
          occupation: draft!.occupation.trim(),
          affiliation: draft!.affiliation.trim(),
          origin: draft!.origin.trim(),
          tags: draft!.tags
            .split(/[、,，\s]+/)
            .map((tag) => tag.trim())
            .filter(Boolean)
            .slice(0, 12),
          hp: draft!.hp,
          energy: draft!.energy,
          stress: draft!.stress,
          attributes: draft!.attributes,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["gm-edit-character", tabId] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已儲存");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "儲存失敗"),
  });

  if (character.isLoading || !draft) {
    return (
      <section className="panel p-4" aria-label="GM 改角色">
        <p className="text-sm text-muted">載入角色中…</p>
      </section>
    );
  }
  if (character.isError) {
    return (
      <section className="panel p-4" aria-label="GM 改角色">
        <p className="text-sm text-hp">角色載入失敗。</p>
        <button type="button" onClick={onClose} className="mt-3 h-10 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm">
          關閉
        </button>
      </section>
    );
  }

  const resource = (
    label: string,
    key: "hp" | "energy" | "stress",
  ) => (
    <div>
      <p className="kicker">{label}（現值／上限）</p>
      <div className="mt-1 flex items-center gap-1.5">
        <input
          type="number"
          aria-label={`${label}現值`}
          value={draft[key].current}
          onChange={(event) =>
            setDraft({ ...draft, [key]: { ...draft[key], current: Number(event.target.value) || 0 } })
          }
          className={numCls}
        />
        <span className="text-muted">/</span>
        <input
          type="number"
          aria-label={`${label}上限`}
          value={draft[key].max}
          onChange={(event) =>
            setDraft({ ...draft, [key]: { ...draft[key], max: Number(event.target.value) || 0 } })
          }
          className={numCls}
        />
      </div>
    </div>
  );

  return (
    <section className="panel p-4" aria-label={`GM 改角色：${draft.name}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="kicker">GM 改玩家角色</p>
          <h3 className="mt-1 font-serif text-xl leading-tight">{draft.name || tabId}</h3>
          <p className="mt-1 text-xs text-muted">{tabId}</p>
        </div>
        <button type="button" onClick={onClose} className="h-10 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">
          關閉
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="kicker">名字</span>
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="kicker">職業</span>
          <input value={draft.occupation} onChange={(e) => setDraft({ ...draft, occupation: e.target.value })} className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="kicker">所屬</span>
          <input value={draft.affiliation} onChange={(e) => setDraft({ ...draft, affiliation: e.target.value })} className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="kicker">起源／階層</span>
          <input value={draft.origin} onChange={(e) => setDraft({ ...draft, origin: e.target.value })} className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block sm:col-span-2">
          <span className="kicker">標籤</span>
          <input value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} className={`mt-1 ${inputCls}`} />
        </label>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {resource("生命", "hp")}
        {resource("壓力", "stress")}
        {resource("能量", "energy")}
      </div>

      {draft.attributes.length > 0 ? (
        <div className="mt-5">
          <p className="kicker">屬性／技能</p>
          <ul className="mt-2 space-y-2">
            {draft.attributes.map((block, index) => (
              <li key={index} className="grid grid-cols-[1fr_64px_1fr_64px] items-center gap-1.5">
                <input
                  aria-label={`屬性 ${index + 1} 名`}
                  value={block.name}
                  onChange={(e) => {
                    const attributes = [...draft.attributes];
                    attributes[index] = { ...block, name: e.target.value };
                    setDraft({ ...draft, attributes });
                  }}
                  className={inputCls}
                />
                <input
                  type="number"
                  aria-label={`${block.name} 值`}
                  value={block.value}
                  onChange={(e) => {
                    const attributes = [...draft.attributes];
                    attributes[index] = { ...block, value: Number(e.target.value) || 0 };
                    setDraft({ ...draft, attributes });
                  }}
                  className={numCls}
                />
                <input
                  aria-label={`技能 ${index + 1} 名`}
                  value={block.skillName}
                  onChange={(e) => {
                    const attributes = [...draft.attributes];
                    attributes[index] = { ...block, skillName: e.target.value };
                    setDraft({ ...draft, attributes });
                  }}
                  className={inputCls}
                />
                <input
                  type="number"
                  aria-label={`${block.skillName} 值`}
                  value={block.skillValue}
                  onChange={(e) => {
                    const attributes = [...draft.attributes];
                    attributes[index] = { ...block, skillValue: Number(e.target.value) || 0 };
                    setDraft({ ...draft, attributes });
                  }}
                  className={numCls}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <button
        type="button"
        disabled={save.isPending || !draft.name.trim()}
        onClick={() => save.mutate()}
        className="mt-5 h-11 w-full rounded-[var(--radius-sm)] bg-fg text-sm text-bg transition-opacity hover:opacity-85 disabled:opacity-40"
      >
        {save.isPending ? "儲存中…" : "儲存改動"}
      </button>
    </section>
  );
}
