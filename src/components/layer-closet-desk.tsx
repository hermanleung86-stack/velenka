import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileFrame } from "@/components/chrome";
import { cn } from "@/lib/utils";
import {
  DEFAULT_LOOKS,
  FIGURES,
  LAYER_H,
  LAYER_STORE,
  LAYER_W,
  type FigureId,
  type Look,
  checkOnePartKeepsFace,
  checkRaiseKeepsClothes,
  checkRestore,
  checkSharedTopKeepsFace,
  dumpLooks,
  layersFor,
  parseLooks,
} from "@/lib/layer-closet";

function readBook() {
  if (typeof window === "undefined") return { a: { ...DEFAULT_LOOKS.a }, b: { ...DEFAULT_LOOKS.b } };
  return parseLooks(window.localStorage.getItem(LAYER_STORE));
}

export function LayerClosetDesk() {
  const [who, setWho] = useState<FigureId>("a");
  const [book, setBook] = useState(readBook);
  const [restored, setRestored] = useState(false);
  const look = book[who];

  useEffect(() => {
    setRestored(window.localStorage.getItem(LAYER_STORE) !== null);
  }, []);

  function save(next: Record<FigureId, Look>) {
    setBook(next);
    window.localStorage.setItem(LAYER_STORE, dumpLooks(next));
    setRestored(true);
  }

  function pick<K extends keyof Look>(key: K, value: Look[K]) {
    save({ ...book, [who]: { ...look, [key]: value } });
  }

  const layers = layersFor(who, look);
  const checks = [
    ["只換上衣，臉和其他部位留著", checkOnePartKeepsFace(who, look)],
    ["兩人穿同一件上衣，臉不同", checkSharedTopKeepsFace(look)],
    ["舉手保留上衣、下裝和鞋", checkRaiseKeepsClothes(who, look)],
    ["兩個角色的選擇都能存回", checkRestore(book)],
  ] as const;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4">
      <div>
        <p className="kicker">開發測試</p>
        <h1 className="mt-1 font-serif text-2xl">分層更衣室</h1>
        <p className="mt-1 text-sm text-muted">色塊示意。不影響正式角色卡，也不會生圖。選擇記在這個瀏覽器。</p>
        <Link to="/" className="mt-2 inline-block text-sm text-muted">回主頁</Link>
      </div>
      <div className="flex gap-1.5">
        {FIGURES.map((figure) => (
          <button
            key={figure.id}
            type="button"
            onClick={() => setWho(figure.id)}
            className={who === figure.id ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"}
          >
            角色{figure.name}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <FileFrame tone="photo" className="bg-elevated">
          <div className="relative mx-auto" style={{ width: 180, height: 312 }}>
            {layers.map((layer) => (
              <img
                key={layer.slot}
                src={layer.src}
                alt=""
                className="absolute inset-0 size-full"
                style={{ width: "100%", height: "100%" }}
              />
            ))}
          </div>
        </FileFrame>
        <div className="space-y-4">
          <Slot title="姿勢" empty="" current={look.pose} options={[["stand", "站立"], ["raise", "舉一只手"]]} onPick={(id) => pick("pose", id as Look["pose"])} />
          <Slot title="上衣" empty="" current={look.top} options={[["red", "紅"], ["blue", "藍"]]} onPick={(id) => pick("top", id as Look["top"])} />
          <Slot title="下裝" empty="" current={look.bottom} options={[["navy", "深藍"], ["olive", "橄欖"]]} onPick={(id) => pick("bottom", id as Look["bottom"])} />
          <Slot title="鞋子" empty="" current={look.shoes} options={[["black", "黑"], ["white", "白"]]} onPick={(id) => pick("shoes", id as Look["shoes"])} />
          <Slot title="髮型" empty="" current={look.hair} options={[["short", "短"], ["long", "長"]]} onPick={(id) => pick("hair", id as Look["hair"])} />
          <Slot title="表情" empty="" current={look.expression} options={[["smile", "微笑"], ["flat", "平"]]} onPick={(id) => pick("expression", id as Look["expression"])} />
          <Slot title="帽子" empty="不戴" current={look.hat} options={[["cap", "帽"]]} onPick={(id) => pick("hat", id as Look["hat"])} />
        </div>
      </div>
      <div>
        <p className="kicker">這頁檢查</p>
        <ul className="mt-2 space-y-1 text-sm">
          {checks.map(([label, ok]) => (
            <li key={label}>{ok ? "通過" : "未過"} · {label}</li>
          ))}
          <li>{restored ? "這個瀏覽器已有紀錄" : "尚未寫入這個瀏覽器"}</li>
        </ul>
        <button
          type="button"
          className="mt-3 h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"
          onClick={() => setBook(readBook())}
        >
          重新讀取
        </button>
      </div>
      <div>
        <p className="kicker">圖層對齊</p>
        <p className="mt-1 text-sm text-muted">畫布 {LAYER_W}×{LAYER_H}。正式圖請畫在同樣位置，其餘留透明。</p>
        <img src="/dev/layer-closet/align.svg" alt="圖層對齊示意" className="mt-2 w-full max-w-md bg-elevated" />
      </div>
    </div>
  );
}

function Slot({
  title,
  current,
  options,
  empty,
  onPick,
}: {
  title: string;
  current: string;
  options: Array<[string, string]>;
  empty: string;
  onPick: (id: string) => void;
}) {
  return (
    <div>
      <p className="kicker">{title}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {empty ? (
          <button
            type="button"
            onClick={() => onPick("")}
            className={cn(
              "w-14 rounded-[var(--radius-sm)] text-[10px] leading-tight",
              !current ? "bg-fg text-bg" : "bg-elevated",
            )}
          >
            <span className="flex size-14 items-center justify-center px-1 text-center">{empty}</span>
          </button>
        ) : null}
        {options.map(([id, label]) => {
          const on = current === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onPick(id)}
              className={cn(
                "w-14 rounded-[var(--radius-sm)] text-[10px] leading-tight",
                on ? "bg-fg text-bg" : "bg-elevated",
              )}
            >
              <span className="flex size-14 items-center justify-center px-1 text-center">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
