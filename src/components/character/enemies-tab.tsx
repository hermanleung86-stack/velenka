import { useQuery } from "@tanstack/react-query";
import { EyeOff } from "lucide-react";
import { EnemyCard } from "@/components/enemy-card";
import { loadPublishedEnemiesFn } from "@/lib/sheet/server";
import { useLiveInterval } from "@/lib/live-interval";

export function EnemiesTab() {
  const live = useLiveInterval(20_000);
  const query = useQuery({
    queryKey: ["published-enemies"],
    queryFn: () => loadPublishedEnemiesFn(),
    refetchInterval: live,
    refetchIntervalInBackground: false,
  });
  const enemies = query.data ?? [];

  if (query.isLoading && !query.data) {
    return (
      <section className="stagger-in px-4 pt-4">
        <p className="text-sm text-muted">正在調閱敵情…</p>
      </section>
    );
  }

  if (enemies.length === 0) {
    return (
      <section className="stagger-in px-4 pt-4">
        <article className="slip flex items-start gap-3">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-subtle" />
          <div>
            <p className="slip-index">EN-00</p>
            <p className="font-serif text-lg leading-tight">還沒有公開的敵人</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              預設為空。GM 在 GM 房間勾選並決定後，隊伍才能看到對應資料。
            </p>
          </div>
        </article>
      </section>
    );
  }

  return (
    <section className="stagger-in space-y-3 px-4 pt-4 pb-4">
      <p className="text-xs leading-relaxed text-muted">
        這次冒險已公開 {enemies.length} 名敵人。
      </p>
      {enemies.map((enemy) => (
        <EnemyCard key={enemy.id} enemy={enemy} />
      ))}
    </section>
  );
}
