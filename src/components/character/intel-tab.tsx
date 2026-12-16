import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { EyeOff } from "lucide-react";
import { EnemyCard } from "@/components/enemy-card";
import { loadPublishedEnemiesFn } from "@/lib/sheet/server";
import { listSharedIntelBriefsFn, listSharedIntelEnemiesFn } from "@/lib/sheet/intel";
import { useLiveInterval } from "@/lib/live-interval";
import { cn } from "@/lib/utils";
import type { IntelBrief, IntelEnemy } from "@/lib/sheet/intel-db";

export function IntelTab() {
  const [pane, setPane] = useState<"briefs" | "enemies">("briefs");
  return (
    <section className="stagger-in px-4 pt-3 pb-4">
      <div
        role="tablist"
        aria-label="資料分類"
        className="flex rounded-[var(--radius-sm)] bg-elevated p-0.5"
      >
        {(
          [
            ["briefs", "任務資料"],
            ["enemies", "敵人"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pane === id}
            onClick={() => setPane(id)}
            className={cn(
              "h-10 flex-1 rounded-[var(--radius-xs)] text-sm",
              pane === id ? "bg-surface text-fg" : "text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {pane === "briefs" ? <BriefsPane /> : <EnemiesPane />}
    </section>
  );
}

function BriefsPane() {
  const live = useLiveInterval(20_000);
  const query = useQuery({
    queryKey: ["intel-shared-briefs"],
    queryFn: () => listSharedIntelBriefsFn(),
    refetchInterval: live,
    refetchIntervalInBackground: false,
  });
  const rows = query.data ?? [];
  if (query.isLoading && !query.data) {
    return <p className="mt-4 text-sm text-muted">正在調閱任務資料…</p>;
  }
  if (rows.length === 0) {
    return (
      <article className="slip mt-4 flex items-start gap-3">
        <EyeOff className="mt-0.5 size-4 shrink-0 text-subtle" />
        <div>
          <p className="slip-index">IN-00</p>
          <p className="font-serif text-lg leading-tight">還沒有任務資料</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            到 GM 房間新增並分享後，這裡才會出現。
          </p>
        </div>
      </article>
    );
  }
  return (
    <ul className="mt-4 space-y-3">
      {rows.map((row) => (
        <li key={row.id}>
          <BriefCard row={row} />
        </li>
      ))}
    </ul>
  );
}

function EnemiesPane() {
  const live = useLiveInterval(20_000);
  const intel = useQuery({
    queryKey: ["intel-shared-enemies"],
    queryFn: () => listSharedIntelEnemiesFn(),
    refetchInterval: live,
    refetchIntervalInBackground: false,
  });
  const sheet = useQuery({
    queryKey: ["published-enemies"],
    queryFn: () => loadPublishedEnemiesFn(),
    refetchInterval: live,
    refetchIntervalInBackground: false,
  });
  const custom = intel.data ?? [];
  const published = sheet.data ?? [];
  const loading =
    (intel.isLoading && !intel.data) || (sheet.isLoading && !sheet.data);
  if (loading) {
    return <p className="mt-4 text-sm text-muted">正在調閱敵情…</p>;
  }
  if (custom.length === 0 && published.length === 0) {
    return (
      <article className="slip mt-4 flex items-start gap-3">
        <EyeOff className="mt-0.5 size-4 shrink-0 text-subtle" />
        <div>
          <p className="slip-index">EN-00</p>
          <p className="font-serif text-lg leading-tight">還沒有公開的敵人</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            到 GM 房間新增並分享後，隊伍才能看到。
          </p>
        </div>
      </article>
    );
  }
  return (
    <div className="mt-4 space-y-3">
      {custom.map((row) => (
        <IntelEnemyCard key={row.id} row={row} />
      ))}
      {published.map((enemy) => (
        <EnemyCard key={enemy.id} enemy={enemy} />
      ))}
    </div>
  );
}

function IntelEnemyCard({ row }: { row: IntelEnemy }) {
  return (
    <article className="slip">
      <p className="slip-index">{row.id}</p>
      <div className="flex items-start gap-3">
        <div className="h-24 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated">
          {row.imageUrl ? (
            <img src={row.imageUrl} alt="" className="size-full object-cover object-top" />
          ) : (
            <div className="flex size-full items-center justify-center font-serif text-xl text-subtle">
              {row.name.slice(0, 1) || "?"}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg leading-tight">{row.name}</p>
          {row.hp ? (
            <p className="mt-2">
              <span className="kicker block">血量</span>
              <span className="mt-0.5 block font-serif text-xl tabular-nums leading-none text-hp">
                {row.hp}
              </span>
            </p>
          ) : null}
        </div>
      </div>
      <div className="enemy-combat mt-3">
        <p className="min-w-0 rounded-[var(--radius-xs)] bg-elevated px-2 py-2">
          <span className="kicker block">命中</span>
          <span className="mt-1 block font-serif text-lg tabular-nums leading-none">
            {row.hit || "—"}
          </span>
        </p>
        <p className="min-w-0 rounded-[var(--radius-xs)] bg-elevated px-2 py-2">
          <span className="kicker block">回避</span>
          <span className="mt-1 block font-serif text-lg tabular-nums leading-none">
            {row.dodge || "—"}
          </span>
        </p>
      </div>
      {row.traits ? (
        <p className="mt-3 text-sm leading-relaxed">
          <span className="kicker block">特性</span>
          <span className="mt-1 block">{row.traits}</span>
        </p>
      ) : null}
    </article>
  );
}

function BriefCard({ row }: { row: IntelBrief }) {
  return (
    <article className="slip">
      <p className="slip-index">{row.id}</p>
      {row.imageUrl ? (
        <div className="overflow-hidden rounded-[var(--radius-sm)] bg-elevated">
          <img src={row.imageUrl} alt="" className="w-full object-cover" />
        </div>
      ) : null}
      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
        {row.detail || "—"}
      </p>
    </article>
  );
}
