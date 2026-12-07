import { useEffect, useState } from "react";
import { Download } from "lucide-react";

type Part = { id: string; label: string; table: string; offset: number; limit: number };

export function DataDownload() {
  const [parts, setParts] = useState<Part[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/site-export?part=index");
        if (!res.ok) throw new Error("讀不到資料清單");
        const body = (await res.json()) as { parts?: Part[]; error?: string };
        if (body.error) throw new Error(body.error);
        setParts(body.parts ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "讀不到資料清單");
      }
    };
    void run();
  }, []);

  async function save(part: Part) {
    setBusy(part.id);
    setError("");
    try {
      const params = new URLSearchParams({
        part: part.id,
        table: part.table,
        offset: String(part.offset),
        limit: String(part.limit),
      });
      const res = await fetch(`/api/site-export?${params}`);
      if (!res.ok) throw new Error("下載失敗");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `velenka-${part.id}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "下載失敗");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="mt-4 rounded-[var(--radius-sm)] border border-accent bg-accent/10 p-3">
      <h2 className="font-serif text-xl">下載全部資料</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        角色、更衣室圖、解鎖和設定。圖很多，所以分成幾份，每一份都要按一次。
      </p>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      {parts === null ? <p className="mt-2 text-sm">正在列出可以下載的份數…</p> : null}
      {parts && parts.length === 0 ? <p className="mt-2 text-sm">這個站的資料庫是空的。</p> : null}
      {parts && parts.length > 0 ? (
        <div className="mt-3 grid gap-2">
          {parts.map((part, index) => (
            <button
              key={part.id}
              type="button"
              disabled={busy === part.id}
              onClick={() => void save(part)}
              className="flex h-11 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-accent px-3 text-sm text-accent-fg disabled:opacity-50"
            >
              <Download className="size-4" />
              {busy === part.id ? "下載中…" : `下載第 ${index + 1} 份 · ${part.label}`}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
