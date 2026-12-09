import { useState } from "react";
import { PACK_CATALOG, PACK_CATEGORIES, type PackCatalogItem } from "@/lib/sheet/pack-catalog";

export function PackPicker({ remaining, onAdd }: {
  remaining: number;
  onAdd: (item: PackCatalogItem) => void;
}) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const term = search.trim().toLocaleLowerCase();
  const results = PACK_CATALOG.filter((item) =>
    (!category || item.category === category) &&
    (!term || item.name.toLocaleLowerCase().includes(term)),
  );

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
      <p className="mt-2 text-xs text-muted">標價供遊戲內參考。加入背包不扣款。</p>
      <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto">
        {results.map((item) => (
          <li key={item.name}>
            <button type="button" disabled={item.slots > remaining} onClick={() => onAdd(item)} aria-label={`加入 ${item.name}`} className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm disabled:opacity-60">
              <span>{item.name}</span>
              <span className="shrink-0 text-xs text-muted">
                {item.slots} 格 · {item.price > 0 ? `標價 ${item.price}` : "無標價"}
                {item.slots > remaining ? " · 空間不足" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {results.length === 0 && <p role="status" className="mt-2 text-sm text-muted">沒有符合的道具</p>}
    </details>
  );
}
