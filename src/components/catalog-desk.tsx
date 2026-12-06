import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import {
  deleteCatalogFn,
  listCatalogFn,
  saveCatalogFn,
  SHOP_CATS,
  type CatalogItem,
} from "@/lib/sheet/catalog";

const CRAFT_CATS = ["普通物品", "藥劑", "科技物品", "術力物品", "特殊物品", "神秘學物品"];
const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return message && message.length < 90 ? `保存失敗：${message}` : "保存失敗";
}

function ItemRow({
  row,
  kind,
  onSave,
  onDelete,
}: {
  row: CatalogItem;
  kind: "craft" | "shop";
  onSave: (item: CatalogItem) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState(row);
  useEffect(() => {
    setDraft(row);
  }, [row]);

  return (
    <li className="rounded-[var(--radius-sm)] border border-border p-2">
      <div className="grid grid-cols-2 gap-1.5">
        <input
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          placeholder="名稱"
          className={`${field} col-span-2`}
        />
        {kind === "craft" ? (
          <>
            <label className="text-[11px] text-subtle">
              分類
              <select
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                className={`${field} mt-1`}
              >
                {CRAFT_CATS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] text-subtle">
              知識
              <input
                type="number"
                min={0}
                value={draft.need}
                onChange={(event) => setDraft({ ...draft, need: Number(event.target.value) || 0 })}
                className={`${field} mt-1`}
              />
            </label>
            <label className="text-[11px] text-subtle">
              材料費
              <input
                type="number"
                min={0}
                value={draft.price}
                onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) || 0 })}
                className={`${field} mt-1`}
              />
            </label>
            <label className="col-span-2 text-[11px] text-subtle">
              配方（普通物品可留空）
              <input
                value={draft.recipe}
                onChange={(event) => setDraft({ ...draft, recipe: event.target.value })}
                className={`${field} mt-1`}
              />
            </label>
          </>
        ) : (
          <>
            <label className="text-[11px] text-subtle">
              分類
              <select
                value={SHOP_CATS.includes(draft.category as (typeof SHOP_CATS)[number]) ? draft.category : "食物"}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                className={`${field} mt-1`}
              >
                {SHOP_CATS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] text-subtle">
              銀幣
              <input
                type="number"
                min={0}
                value={draft.price}
                onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) || 0 })}
                className={`${field} mt-1`}
              />
            </label>
          </>
        )}
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => onSave(draft)} className="h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg">
          保存
        </button>
        <button type="button" onClick={() => onDelete(row.id)} className="h-9 px-2 text-xs text-muted">
          刪除
        </button>
      </div>
    </li>
  );
}

export function CatalogDesk({ kind }: { kind: "craft" | "shop" }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["upgrade-catalog"], queryFn: () => listCatalogFn() });
  const [name, setName] = useState("");
  const rows = (list.data ?? []).filter((row) => row.kind === kind);
  const surgery = (list.data ?? []).find((row) => row.kind === "surgery");

  const save = useMutation({
    mutationFn: (item: CatalogItem) =>
      saveCatalogFn({
        data: {
          id: item.id || undefined,
          kind: item.kind,
          name: item.name,
          category: item.category,
          price: item.price,
          need: item.need,
          recipe: item.recipe,
        },
      }),
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["upgrade-catalog"] });
      toast.success("已保存");
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteCatalogFn({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["upgrade-catalog"] });
      toast.success("已刪除");
    },
  });

  return (
    <FoldSection title={kind === "craft" ? "Crafting" : "Shopping"} className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        {kind === "craft"
          ? "材料費大約是店裡同類價錢的一半。普通物品不用配方，其他要知識，也可以要求配方。"
          : "店裡的價錢是銀幣，分成食物、飲品、日用、裝備、票券。100 銀幣 = 1 金幣。"}
      </p>
      {kind === "craft" && surgery ? (
        <label className="panel flex items-end gap-2 p-3 text-xs text-subtle">
          整容銀幣
          <input
            type="number"
            min={0}
            value={surgery.price}
            onChange={(event) => save.mutate({ ...surgery, price: Number(event.target.value) || 0 })}
            className="h-9 w-24 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
          />
        </label>
      ) : null}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = name.trim();
          if (!next) return;
          save.mutate({
            id: "",
            kind,
            name: next,
            category: kind === "craft" ? "普通物品" : "食物",
            price: kind === "shop" ? 10 : 0,
            need: 0,
            recipe: "",
          });
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="新名稱"
          className={field}
        />
        <button type="submit" className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
          新增
        </button>
      </form>
      <ul className="space-y-2">
        {rows.map((row) => (
          <ItemRow
            key={row.id}
            row={row}
            kind={kind}
            onSave={(item) => {
              if (!item.name.trim()) return;
              save.mutate({ ...item, kind });
            }}
            onDelete={(id) => remove.mutate(id)}
          />
        ))}
      </ul>
    </FoldSection>
  );
}
