import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import {
  MAP_COLS,
  MAP_ROWS,
  baseWorldMap,
  cellsInRect,
  colName,
  factionColor,
  getWorldMapFn,
  parseCell,
  setWorldMapFn,
  type MapRegion,
} from "@/lib/sheet/world-map";

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";
const COLS = Array.from({ length: MAP_COLS }, (_, index) => colName(index));
const LABEL_W = 22;
const LABEL_H = 16;
const TONE: Record<string, string> = {
  外城: "#7d9a62",
  城牆: "#c8c8d2",
  城門: "#f0c14a",
  城廓: "#efe6d4",
  主城: "#e07a3d",
  廣場: "#f6edd6",
  城郊: "#3e9a58",
  道路: "#f3d78a",
  河流: "#3a88c4",
  湖泊: "#2b6ea3",
  森林: "#1e7a3a",
  丘陵: "#a08a58",
  農田: "#d4b84a",
  術士學院: "#8b6cff",
  灰石鎮: "#e0a85a",
  鹽埠鎮: "#4aa3c7",
  渡口鎮: "#d15b86",
  柳塘村: "#8fd06a",
  麥田村: "#e6c85a",
  風車村: "#7eb6e8",
  青溪村: "#5ecfb0",
};

function tone(name: string) {
  return TONE[name] || factionColor(name);
}

function spanLabel(cells: string[]) {
  if (cells.length === 0) return "";
  if (cells.length === 1) return cells[0];
  const parsed = cells.map((cell) => {
    const match = cell.match(/^([A-Z]+)(\d+)$/);
    return match ? { c: match[1] ?? "", r: Number(match[2]) } : null;
  });
  if (parsed.some((row) => !row)) return `${cells.length} 格`;
  const cols = [...new Set(parsed.map((row) => row?.c))];
  const rows = parsed.map((row) => row?.r ?? 0);
  const minR = Math.min(...rows);
  const maxR = Math.max(...rows);
  const width = cols.length;
  const height = maxR - minR + 1;
  if (width * height !== cells.length) return `${cells.length} 格`;
  const ordered = [...cols].filter((col): col is string => Boolean(col)).sort((a, b) => a.length - b.length || a.localeCompare(b));
  return `${ordered[0]}${minR}–${ordered[ordered.length - 1]}${maxR}`;
}

export function MapDesk() {
  const queryClient = useQueryClient();
  const seeded = useMemo(() => baseWorldMap(), []);
  const map = useQuery({
    queryKey: ["world-map"],
    queryFn: () => getWorldMapFn(),
    placeholderData: seeded,
  });
  const regions = map.data?.regions?.length ? map.data.regions : seeded.regions;
  const [name, setName] = useState("術士學院");
  const [faction, setFaction] = useState("術士學院");
  const [from, setFrom] = useState("A1");
  const [to, setTo] = useState("B3");
  const [mode, setMode] = useState<"box" | "tap">("box");
  const [selected, setSelected] = useState<string[]>([]);
  const anchor = useRef("");
  const save = useMutation({
    mutationFn: (next: MapRegion[]) => setWorldMapFn({ data: { regions: next } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["world-map"], next);
      toast.success("地圖已保存");
    },
    onError: () => toast.error("地圖沒有保存"),
  });
  const paint = useMemo(() => {
    const colors = new Map<string, string>();
    for (const region of regions) {
      const color = tone(region.faction || region.name);
      for (const cell of region.cells) colors.set(cell, color);
    }
    return colors;
  }, [regions]);
  const chosen = useMemo(() => new Set(selected), [selected]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<"fit" | "mid" | "near">("fit");
  const [fitCell, setFitCell] = useState(4);
  const cell = zoom === "fit" ? fitCell : zoom === "mid" ? 8 : 14;
  const labelW = cell >= 10 ? LABEL_W : 0;
  const labelH = cell >= 10 ? LABEL_H : 0;
  const layout = useRef({ cell, labelW, labelH });
  layout.current = { cell, labelW, labelH };

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => {
      const next = Math.max(2, Math.floor(frame.clientWidth / MAP_COLS));
      setFitCell(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = labelW + MAP_COLS * cell;
    const height = labelH + MAP_ROWS * cell;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#141414";
    ctx.fillRect(0, 0, width, height);
    if (labelH > 0) {
      ctx.font = "9px sans-serif";
      ctx.fillStyle = "#bdbdbd";
      ctx.textAlign = "center";
      for (let c = 0; c < MAP_COLS; c += 1) {
        ctx.fillText(COLS[c] ?? "", labelW + c * cell + cell / 2, 11);
      }
      ctx.textAlign = "right";
      for (let r = 1; r <= MAP_ROWS; r += 1) {
        ctx.fillText(String(r), labelW - 3, labelH + (r - 1) * cell + 9);
      }
    }
    const gap = cell >= 8 ? 1 : 0;
    for (let r = 1; r <= MAP_ROWS; r += 1) {
      for (let c = 0; c < MAP_COLS; c += 1) {
        const id = `${COLS[c]}${r}`;
        ctx.fillStyle = chosen.has(id) ? "#fff1a8" : paint.get(id) || "#222";
        ctx.fillRect(labelW + c * cell, labelH + (r - 1) * cell, cell - gap, cell - gap);
      }
    }
  }, [paint, chosen, cell, labelW, labelH]);

  function cellFromEvent(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const { cell: size, labelW: left, labelH: top } = layout.current;
    const x = ((event.clientX - box.left) / box.width) * (left + MAP_COLS * size);
    const y = ((event.clientY - box.top) / box.height) * (top + MAP_ROWS * size);
    const c = Math.floor((x - left) / size);
    const r = Math.floor((y - top) / size) + 1;
    if (c < 0 || c >= MAP_COLS || r < 1 || r > MAP_ROWS) return "";
    return `${COLS[c]}${r}`;
  }

  function mark(cells: string[]) {
    const place = name.trim().slice(0, 24);
    const side = (faction.trim() || place).slice(0, 24);
    if (!place) {
      toast.error("先寫地點名字");
      return;
    }
    if (cells.length === 0) {
      toast.error("先選格子");
      return;
    }
    const taken = new Set(cells);
    const kept = regions
      .map((region) => ({ ...region, cells: region.cells.filter((cell) => !taken.has(cell)) }))
      .filter((region) => region.cells.length > 0);
    const same = kept.find((region) => region.name === place && region.faction === side);
    const next = same
      ? kept.map((region) => (region === same ? { ...region, cells: [...region.cells, ...cells] } : region))
      : [...kept, { id: `r${Date.now().toString(36)}`, name: place, faction: side, cells }];
    setSelected([]);
    save.mutate(next);
  }

  function drop(id: string) {
    save.mutate(regions.filter((region) => region.id !== id));
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const id = cellFromEvent(event);
    if (!id) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "tap") {
      setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
      anchor.current = "";
      return;
    }
    anchor.current = id;
    setSelected([id]);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (mode !== "box" || !anchor.current) return;
    const id = cellFromEvent(event);
    if (!id) return;
    setSelected(cellsInRect(anchor.current, id));
  }

  return (
    <div className="mt-4 space-y-3">
      <FoldSection title="標記" compact>
        <p className="text-sm leading-relaxed text-muted">地圖往四面擴大。東西南北都有彎城牆，每面一個門。主城在中間，接近圓形，大約佔全圖四分之一。村鎮分開，路是彎的。用全圖一次看完。</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-xs text-muted">
            地點
            <input value={name} onChange={(event) => setName(event.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="text-xs text-muted">
            勢力
            <input value={faction} onChange={(event) => setFaction(event.target.value)} className={`${field} mt-1`} list="map-factions" />
          </label>
        </div>
        <datalist id="map-factions">
          {["術士學院", "靈探", "執法隊", "邊防軍", "貴族", "平民", "無主"].map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => setMode("box")} className={`h-9 rounded-[var(--radius-sm)] px-3 text-sm ${mode === "box" ? "bg-fg text-bg" : "bg-elevated"}`}>
            框選
          </button>
          <button type="button" onClick={() => setMode("tap")} className={`h-9 rounded-[var(--radius-sm)] px-3 text-sm ${mode === "tap" ? "bg-fg text-bg" : "bg-elevated"}`}>
            點選
          </button>
          <span className="self-center text-xs text-muted">已選 {selected.length} 格</span>
        </div>
        <div className="mt-2 grid grid-cols-[1fr_1fr_auto] gap-2">
          <input value={from} onChange={(event) => setFrom(event.target.value.toUpperCase())} aria-label="從" placeholder="A1" className={field} />
          <input value={to} onChange={(event) => setTo(event.target.value.toUpperCase())} aria-label="到" placeholder="B3" className={field} />
          <button
            type="button"
            onClick={() => {
              const cells = cellsInRect(from, to);
              if (!parseCell(from) || !parseCell(to) || cells.length === 0) {
                toast.error("格子要寫成 A1 這種");
                return;
              }
              setSelected(cells);
            }}
            className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"
          >
            選這塊
          </button>
        </div>
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={save.isPending} onClick={() => mark(selected)} className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50">
            標記選取
          </button>
          <button type="button" onClick={() => setSelected([])} className="h-10 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">
            取消選取
          </button>
        </div>
      </FoldSection>
      <div className="flex flex-wrap gap-1.5">
        {regions.map((region) => (
          <span key={region.id} className="inline-flex items-center gap-1 rounded-full bg-elevated px-2 py-1 text-[11px]">
            <span className="size-2.5 rounded-[2px]" style={{ background: tone(region.faction || region.name) }} />
            {region.name}
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        {([
          ["fit", "全圖"],
          ["mid", "中"],
          ["near", "近"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setZoom(id)}
            className={`h-9 rounded-[var(--radius-sm)] px-3 text-sm ${zoom === id ? "bg-fg text-bg" : "bg-elevated"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        ref={frameRef}
        className={zoom === "fit" ? "overflow-hidden rounded-[var(--radius-sm)] border border-border bg-[#141414]" : "max-h-[70vh] overflow-auto rounded-[var(--radius-sm)] border border-border bg-[#141414]"}
      >
        <canvas
          ref={canvasRef}
          aria-label="世界地圖"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => {
            anchor.current = "";
          }}
          onPointerCancel={() => {
            anchor.current = "";
          }}
        />
      </div>
      <FoldSection title="已標記" compact defaultOpen>
        {regions.length === 0 ? <p className="text-sm text-muted">還沒有地點。</p> : null}
        <ul className="space-y-2">
          {regions.map((region) => (
            <li key={region.id} className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-border p-2">
              <span className="size-4 shrink-0 rounded-[var(--radius-xs)]" style={{ background: tone(region.faction || region.name) }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{region.name}</span>
                <span className="block truncate text-[11px] text-subtle">
                  {region.faction} · {spanLabel(region.cells)} · {region.cells.length} 格
                </span>
              </span>
              <button type="button" onClick={() => drop(region.id)} className="text-xs text-muted">
                刪除
              </button>
            </li>
          ))}
        </ul>
      </FoldSection>
    </div>
  );
}
