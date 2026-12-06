import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/chrome";
import { EnemyCard } from "@/components/enemy-card";
import {
  loadEnemyCatalogFn,
  loadVisibleEnemyIdsFn,
  setVisibleEnemiesFn,
} from "@/lib/sheet/server";
import { readWebhook } from "@/lib/sheet/overlay";
import { pushFromBrowser } from "@/lib/sheet/client-sync";
import {
  formatEnemyCell,
  readRoomEnemies,
  toggleRoomEnemy,
  writeRoomEnemies,
} from "@/lib/party";
import { ENEMY_CELL, ENEMY_SHEET, ENEMY_SPREADSHEET_URL } from "@/lib/sheet/types";
import { useLiveInterval } from "@/lib/live-interval";

export function RoomEnemies() {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const liveCatalog = useLiveInterval(45_000);
  const liveVisible = useLiveInterval(20_000);
  const catalog = useQuery({
    queryKey: ["enemy-catalog"],
    queryFn: () => loadEnemyCatalogFn(),
    refetchInterval: liveCatalog,
    refetchIntervalInBackground: false,
  });
  const visible = useQuery({
    queryKey: ["visible-enemy-ids"],
    queryFn: () => loadVisibleEnemyIdsFn(),
    refetchInterval: liveVisible,
    refetchIntervalInBackground: false,
  });

  const enemies = catalog.data?.enemies ?? [];

  useEffect(() => {
    const saved = readRoomEnemies();
    if (enemies.length === 0) {
      setPicked(saved);
      return;
    }
    const known = new Set(enemies.map((e) => e.id));
    const next = saved.filter((id) => known.has(id));
    setPicked(next);
    if (next.length !== saved.length) writeRoomEnemies(next);
  }, [enemies]);

  const selected = useMemo(() => {
    const map = new Map(enemies.map((e) => [e.id, e]));
    return picked.flatMap((id) => {
      const hit = map.get(id);
      return hit ? [hit] : [];
    });
  }, [picked, enemies]);

  const published = visible.data ?? [];
  const isLive =
    selected.length === published.length &&
    selected.every((e, i) => e.id === published[i]);

  const decide = useMutation({
    mutationFn: async (ids: string[]) => {
      const webhook = readWebhook();
      const client = await pushFromBrowser(webhook, ENEMY_SHEET, [
        { cell: ENEMY_CELL, value: formatEnemyCell(ids) },
      ]);
      const result = await setVisibleEnemiesFn({
        data: { ids, webhook, clientWrote: client.ok },
      });
      return { ...result, sheetWritten: client.ok || result.sheetWritten };
    },
    onSuccess: (result) => {
      queryClient.setQueryData(["visible-enemy-ids"], result.ids);
      void queryClient.invalidateQueries({ queryKey: ["published-enemies"] });
      if (result.sheetWritten) {
        toast.success(
          result.ids.length
            ? "已公開敵人。玩家打開角色卡的「資料」分頁即可看到。"
            : "已清空公開敵人。玩家分頁會變回空白。",
        );
      } else if (readWebhook()) {
        toast.error("本機已決定，但寫回 Sheet 失敗。請檢查設定裡的網址。");
      } else {
        toast.success("已決定這次敵人。要讓其他裝置看到，請到設定貼上 Apps Script 網址。");
      }
    },
    onError: () => toast.error("決定失敗"),
  });

  function toggle(id: string) {
    setPicked((prev) => toggleRoomEnemy(id, prev));
  }

  return (
    <section className="mt-10">
      <SectionLabel>這次敵人</SectionLabel>
      {catalog.data?.error === "PRIVATE_SHEET" ? (
        <p className="mt-3 text-sm leading-relaxed text-muted">
          還讀不到敵人表。請把該試算表設成「知道連結的人可以檢視」（與角色卷宗相同），然後再打開這頁。
          {" "}
          <a
            href={ENEMY_SPREADSHEET_URL}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline-offset-4 hover:underline"
          >
            開啟敵人表
          </a>
        </p>
      ) : null}
      {catalog.isError && catalog.data?.error !== "PRIVATE_SHEET" ? (
        <p className="mt-3 text-sm text-hp">讀取敵人表失敗，稍後會再試。</p>
      ) : null}
      {catalog.isFetching && enemies.length === 0 && !catalog.data?.error ? (
        <p className="mt-3 text-sm text-muted">正在從敵人表載入分頁…</p>
      ) : null}
      {enemies.length === 0 && !catalog.data?.error && !catalog.isFetching ? (
        <p className="mt-3 text-sm leading-relaxed text-muted">
          敵人表裡還沒有可讀的分頁。每個分頁會成為一張敵人卡。
        </p>
      ) : null}

      {enemies.length > 0 ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            勾選後按決定，隊伍角色卡的「敵人」分頁才會出現這些資料。預設全部隱藏。
          </p>
          <ul className="mt-3 space-y-2">
            {enemies.map((enemy) => {
              const on = picked.includes(enemy.id);
              return (
                <li key={enemy.id}>
                  <EnemyCard
                    enemy={enemy}
                    selectable
                    selected={on}
                    onToggle={() => toggle(enemy.id)}
                  />
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <Button
              type="button"
              className="w-full"
              disabled={decide.isPending}
              onClick={() => decide.mutate(picked)}
            >
              {decide.isPending
                ? "正在決定…"
                : isLive
                  ? picked.length
                    ? "已公開這些敵人"
                    : "玩家目前看不到敵人"
                  : picked.length
                    ? `公開 ${picked.length} 名敵人`
                    : "清空玩家可見敵人"}
            </Button>
            <p className="mt-2 text-center text-xs leading-relaxed text-muted">
              不勾選並決定，玩家的敵人分頁會維持空白。
            </p>
          </div>
        </>
      ) : null}
    </section>
  );
}
