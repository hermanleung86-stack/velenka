import { useState } from "react";
import type { Character } from "@/lib/sheet/types";
import { addClue, addIntel, dropNamedItem, downtimeOf, giveItem, noteRelation } from "@/lib/sheet/upgrade";

const field = "h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";

export function PlayerLog({
  character,
  onPlayPatch,
}: {
  character: Character;
  onPlayPatch: (updater: (c: Character) => Character) => void;
}) {
  const [relName, setRelName] = useState("");
  const [relKind, setRelKind] = useState("");
  const [relDetail, setRelDetail] = useState("");
  const [intelTitle, setIntelTitle] = useState("");
  const [intelDetail, setIntelDetail] = useState("");
  const [clueTitle, setClueTitle] = useState("");
  const [clueDetail, setClueDetail] = useState("");
  const [clueFrom, setClueFrom] = useState("");
  const [itemName, setItemName] = useState("");
  const downtime = downtimeOf(character);

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-muted">
        這一場可以記關係改變、得到的情報、線索和道具。角色卡其他部分只有 GM 能改。
      </p>
      <form
        className="slip space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!relName.trim()) return;
          onPlayPatch((current) => noteRelation(current, relName, relKind, relDetail));
          setRelName("");
          setRelKind("");
          setRelDetail("");
        }}
      >
        <p className="text-sm">關係改變</p>
        <input value={relName} onChange={(event) => setRelName(event.target.value)} placeholder="誰" className={field} />
        <input value={relKind} onChange={(event) => setRelKind(event.target.value)} placeholder="現在的關係" className={field} />
        <input value={relDetail} onChange={(event) => setRelDetail(event.target.value)} placeholder="改變了什麼" className={field} />
        <button type="submit" className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">記下</button>
        {character.relationships.filter((row) => row.name.trim()).slice(0, 6).map((row) => (
          <p key={`${row.name}-${row.desc}`} className="text-xs leading-relaxed text-muted">
            {row.name} · {row.relation || "關係"} {row.desc ? `· ${row.desc}` : ""}
          </p>
        ))}
      </form>
      <form
        className="slip space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!intelTitle.trim()) return;
          onPlayPatch((current) => addIntel(current, intelTitle, intelDetail));
          setIntelTitle("");
          setIntelDetail("");
        }}
      >
        <p className="text-sm">得到的情報</p>
        <input value={intelTitle} onChange={(event) => setIntelTitle(event.target.value)} placeholder="情報" className={field} />
        <input value={intelDetail} onChange={(event) => setIntelDetail(event.target.value)} placeholder="內容" className={field} />
        <button type="submit" className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">記下</button>
        {downtime.intel.slice(0, 4).map((row) => (
          <p key={row.id} className="text-xs leading-relaxed text-muted">{row.title}{row.detail ? ` · ${row.detail}` : ""}</p>
        ))}
      </form>
      <form
        className="slip space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!clueTitle.trim()) return;
          onPlayPatch((current) => addClue(current, clueTitle, clueDetail, clueFrom.trim() || "現場"));
          setClueTitle("");
          setClueDetail("");
          setClueFrom("");
        }}
      >
        <p className="text-sm">線索</p>
        <input value={clueTitle} onChange={(event) => setClueTitle(event.target.value)} placeholder="線索" className={field} />
        <input value={clueDetail} onChange={(event) => setClueDetail(event.target.value)} placeholder="內容" className={field} />
        <input value={clueFrom} onChange={(event) => setClueFrom(event.target.value)} placeholder="來自哪條情報，可留空" className={field} />
        <button type="submit" className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">記下</button>
        {downtime.clues.slice(0, 4).map((row) => (
          <p key={row.id} className="text-xs leading-relaxed text-muted">{row.title}{row.detail ? ` · ${row.detail}` : ""}</p>
        ))}
      </form>
      <form
        className="slip space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!itemName.trim()) return;
          onPlayPatch((current) => giveItem(current, itemName));
          setItemName("");
        }}
      >
        <p className="text-sm">道具</p>
        <div className="flex gap-2">
          <input value={itemName} onChange={(event) => setItemName(event.target.value)} placeholder="拿到的東西" className={field} />
          <button type="submit" className="h-10 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">放入</button>
        </div>
        <ul className="space-y-1">
          {character.items.map((item, index) =>
            item.trim() ? (
              <li key={`${item}-${index}`} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{item}</span>
                <button
                  type="button"
                  onClick={() => onPlayPatch((current) => dropNamedItem(current, index))}
                  className="shrink-0 text-xs text-muted"
                >
                  移除
                </button>
              </li>
            ) : null,
          )}
        </ul>
      </form>
    </div>
  );
}
