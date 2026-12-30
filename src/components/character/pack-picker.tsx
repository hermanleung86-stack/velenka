import { useRef, useState } from "react";
import { toast } from "sonner";
import type { PackAddition } from "@/lib/sheet/pack-purchase";
import { PACK_CATALOG, PACK_CATEGORIES, type PackCatalogItem } from "@/lib/sheet/pack-catalog";

export function PackPicker({ remaining, cash, onAdd }: {
  remaining: number;
  cash: number;
  onAdd: (request: PackAddition) => Promise<void>;
}) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const term = search.trim().toLocaleLowerCase();
  const results = PACK_CATALOG.filter((item) =>
    (!category || item.category === category) &&
    (!term || item.name.toLocaleLowerCase().includes(term)),
  );

  const [selected, setSelected] = useState<{ item: PackCatalogItem; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  async function add(payment: PackAddition["payment"]) {
    if (!selected || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await onAdd({ purchaseId: selected.id, name: selected.item.name, payment });
      setSelected(null);
      toast.success(payment === "paid" && selected.item.slots > remaining ? "背包放唔落，已放入 Storage" : "已加入背包");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "加入道具失敗");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <details className="mt-3 border-t border-border pt-3">
      <summary className="cursor-pointer text-sm font-medium">加入背包道具</summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block text-sm text-muted">
          道具類別
          <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg">
            <option value="">所有類別</option>
            {PACK_CATEGORIES.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="block text-sm text-muted">
          搜尋道具
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="輸入道具名稱" className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg" />
        </label>
      </div>
      {selected && (
        <div className="mt-3 rounded-[var(--radius-sm)] bg-elevated p-3" aria-live="polite">
          <p className="text-sm">{selected.item.name} · {selected.item.slots} 格</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy || selected.item.price === 0 || selected.item.price > cash} onClick={() => void add("paid")} className="min-h-11 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50">付費 {selected.item.price || "—"}</button>
            <button type="button" disabled={busy || selected.item.slots > remaining} onClick={() => void add("free")} className="min-h-11 rounded-[var(--radius-sm)] border border-border px-3 text-sm disabled:opacity-50">臨時加入</button>
            <button type="button" disabled={busy} onClick={() => setSelected(null)} className="min-h-11 px-2 text-sm text-muted">取消</button>
          </div>
          {selected.item.price > cash && <p className="mt-2 text-xs text-muted">現金不足</p>}
        </div>
      )}
      <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto">
        {results.map((item) => (
          <li key={item.name}>
            <button type="button" disabled={busy} onClick={() => setSelected({ item, id: crypto.randomUUID() })} aria-label={`加入 ${item.name}`} className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm disabled:opacity-60">
              <span>{item.name}</span>
              <span className="shrink-0 text-xs text-muted">
                {item.slots} 格 · {item.price > 0 ? `標價 ${item.price}` : "無標價"}
                {item.slots > remaining ? " · 背包放唔落，買咗入 Storage" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {results.length === 0 && <p role="status" className="mt-2 text-sm text-muted">沒有符合的道具</p>}
    </details>
  );
}
