import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Cog, Flame, Mountain, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { FileFrame } from "@/components/chrome";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { loadAdventureFn, loadCharacterFn, loadRoster, setAdventureFn } from "@/lib/sheet/server";
import { listMissionsFn, loadPartyMissionFn, setPartyMissionFn } from "@/lib/sheet/missions";
import { readWebhook } from "@/lib/sheet/overlay";
import { pushFromBrowser } from "@/lib/sheet/client-sync";
import {
  armorAffectsSkill,
  armorPenalty,
  effectiveSkill,
} from "@/lib/sheet/catalog";
import { formatAdventureCell, readParty, toggleParty, writeParty } from "@/lib/party";
import { woundSkillDelta } from "@/lib/sheet/vitals";
import {
  ADVENTURE_CELL,
  ADVENTURE_SHEET,
  type Character,
  type Resource,
  type RosterEntry,
} from "@/lib/sheet/types";
import { useLiveInterval } from "@/lib/live-interval";

type RoomSize = 2 | 4;
const SIZE_KEY = "velenka-room-size";

function readRoomSize(): RoomSize {
  if (typeof window === "undefined") return 2;
  try {
    return window.localStorage.getItem(SIZE_KEY) === "4" ? 4 : 2;
  } catch {
    return 2;
  }
}

function writeRoomSize(size: RoomSize) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIZE_KEY, String(size));
  } catch {
    /* ignore */
  }
}

export function PartyDesk() {
  const queryClient = useQueryClient();
  const [party, setParty] = useState<string[]>([]);
  const [size, setSize] = useState<RoomSize>(2);
  const liveRoster = useLiveInterval(30_000);
  const liveParty = useLiveInterval(15_000);
  const roster = useQuery({
    queryKey: ["roster"],
    queryFn: () => loadRoster(),
    refetchInterval: liveRoster,
    refetchIntervalInBackground: false,
  });
  const adventure = useQuery({
    queryKey: ["adventure"],
    queryFn: () => loadAdventureFn(),
    refetchInterval: liveParty,
    refetchIntervalInBackground: false,
  });
  const missions = useQuery({
    queryKey: ["missions"],
    queryFn: () => listMissionsFn(),
  });
  const liveMission = useQuery({
    queryKey: ["party-mission"],
    queryFn: () => loadPartyMissionFn(),
  });
  const entries = roster.data ?? [];

  useEffect(() => {
    setSize(readRoomSize());
  }, []);

  useEffect(() => {
    const saved = readParty();
    if (!roster.data || roster.data.length === 0) {
      setParty(saved);
      return;
    }
    const known = new Set(roster.data.map((e) => e.id));
    const next = saved.filter((id) => known.has(id));
    setParty(next);
    if (next.length !== saved.length) writeParty(next);
  }, [roster.data]);

  const selected = useMemo(() => {
    const map = new Map(entries.map((e) => [e.id, e]));
    return party.flatMap((id) => {
      const entry = map.get(id);
      return entry ? [entry] : [];
    });
  }, [party, entries]);

  const vitals = useQueries({
    queries: selected.map((entry) => ({
      queryKey: ["character", entry.id] as const,
      queryFn: async (): Promise<Character> => {
        const remote = await loadCharacterFn({ data: { id: entry.id } });
        if (!remote) throw new Error(`找不到檔案 ${entry.id}`);
        return remote;
      },
      refetchInterval: liveParty,
      refetchIntervalInBackground: false,
    })),
  });

  function toggle(id: string) {
    setParty((prev) => toggleParty(id, prev));
  }

  function pickSize(next: RoomSize) {
    setSize(next);
    writeRoomSize(next);
  }

  const decide = useMutation({
    mutationFn: async (ids: string[]) => {
      const webhook = readWebhook();
      const client = await pushFromBrowser(webhook, ADVENTURE_SHEET, [
        { cell: ADVENTURE_CELL, value: formatAdventureCell(ids) },
      ]);
      const result = await setAdventureFn({
        data: { ids, webhook, clientWrote: client.ok },
      });
      return { ...result, sheetWritten: client.ok || result.sheetWritten };
    },
    onSuccess: (result) => {
      queryClient.setQueryData(["adventure"], result.ids);
      if (result.sheetWritten) {
        toast.success("這次冒險已決定。玩家打開自己的角色卡即可看到隊友。");
      } else if (readWebhook()) {
        toast.error("本機已決定，但寫回 Sheet 失敗。請檢查設定裡的網址。");
      } else {
        toast.success("這次冒險已決定。要讓其他裝置看到，請到設定貼上 Apps Script 網址。");
      }
    },
    onError: () => {
      toast.error("決定失敗");
    },
  });

  const pickMission = useMutation({
    mutationFn: (id: string) => setPartyMissionFn({ data: { id } }),
    onSuccess: (row) => {
      queryClient.setQueryData(["party-mission"], row);
      toast.success(row.id ? `現在任務：${row.label}` : "已取消顯示任務");
    },
    onError: () => toast.error("任務設定失敗"),
  });
  const dense = size === 4;
  const published = adventure.data ?? [];
  const isLive =
    selected.length > 0 &&
    selected.length === published.length &&
    selected.every((entry, i) => entry.id === published[i]);

  return (
    <div className="mt-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="kicker">PARTY</p>
          <h2 className="mt-1 font-serif text-2xl">組隊</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            勾選這次冒險的角色，決定後玩家角色卡就能看到隊友。
          </p>
        </div>
        {selected.length > 0 ? (
          <div
            role="group"
            aria-label="一覽人數"
            className="flex shrink-0 rounded-[var(--radius-sm)] bg-elevated p-0.5"
          >
            {([2, 4] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={size === n}
                aria-label={`一次看 ${n} 人`}
                onClick={() => pickSize(n)}
                className={cn(
                  "flex size-11 items-center justify-center rounded-[var(--radius-xs)] font-serif text-lg tabular-nums",
                  size === n ? "bg-surface text-fg" : "text-muted hover:text-fg",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {selected.length > 0 ? (
        <FoldSection title="這次隊伍" className="mt-5" defaultOpen={false}>
          <ul className={cn("grid grid-cols-2", dense ? "gap-2" : "gap-3")}>
            {selected.map((entry, i) => (
              <li key={entry.id} className="min-w-0">
                <PartyCard
                  entry={entry}
                  character={vitals[i]?.data}
                  loading={Boolean(vitals[i]?.isPending && !vitals[i]?.data)}
                  error={Boolean(vitals[i]?.isError)}
                  dense={dense}
                />
              </li>
            ))}
          </ul>
        </FoldSection>
      ) : null}

      <FoldSection title="勾選名單" className={selected.length > 0 ? "mt-10" : "mt-6"} defaultOpen={false}>
        {selected.length === 0 ? (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            點選參加這次冒險的角色。
          </p>
        ) : null}
        {roster.isLoading ? (
          <p className="mt-3 text-sm text-muted">正在更新名冊…</p>
        ) : null}
        <ul className="mt-3 space-y-2">
          {entries.map((entry) => {
            const on = party.includes(entry.id);
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={
                    on
                      ? `移出冒險：${entry.name || entry.id}`
                      : `加入冒險：${entry.name || entry.id}`
                  }
                  onClick={() => toggle(entry.id)}
                  className={cn(
                    "panel flex min-h-14 w-full items-center gap-3 p-2.5 text-left",
                    on && "ring-1 ring-fg/30",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border",
                      on
                        ? "border-fg bg-accent text-accent-fg"
                        : "border-border text-subtle",
                    )}
                  >
                    {on ? <Check className="size-4" /> : null}
                  </span>
                  <FileFrame
                    compact
                    className="size-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated"
                  >
                    {entry.portrait ? (
                      <img
                        src={entry.portrait}
                        alt=""
                        className="size-12 object-cover object-top outline outline-1 -outline-offset-1 outline-fg/15"
                      />
                    ) : (
                      <div className="flex size-12 items-center justify-center font-serif text-lg text-subtle">
                        {(entry.name || entry.id).slice(0, 1)}
                      </div>
                    )}
                  </FileFrame>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-lg leading-tight">
                      {entry.name}
                    </p>
                    <p className="kicker mt-0.5 truncate">檔案 {entry.id}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </FoldSection>

      <FoldSection title="現在任務" className="mt-8" defaultOpen={false}>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          選一個任務，合照左上角可以顯示「今日副本」。名單來自任務分頁。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => pickMission.mutate("")}
            className={cn(
              "h-10 rounded-[var(--radius-sm)] border px-3 text-sm",
              !liveMission.data?.id
                ? "border-fg bg-elevated text-fg"
                : "border-transparent text-muted hover:text-fg",
            )}
          >
            不指定
          </button>
          {(missions.data ?? []).map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => pickMission.mutate(row.id)}
              className={cn(
                "h-10 rounded-[var(--radius-sm)] border px-3 text-sm",
                liveMission.data?.id === row.id
                  ? "border-fg bg-elevated text-fg"
                  : "border-transparent text-muted hover:text-fg",
              )}
            >
              {row.title.trim() || "未命名"}
            </button>
          ))}
        </div>
        {missions.data?.length === 0 ? (
          <p className="mt-2 text-xs text-muted">還沒有任務。請先到任務分頁新增。</p>
        ) : null}
      </FoldSection>

      {selected.length > 0 ? (
        <div className="sticky bottom-0 z-20 -mx-5 mt-10 border-t border-border bg-bg/92 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md">
          <Button
            type="button"
            className="w-full"
            disabled={decide.isPending}
            onClick={() => decide.mutate(selected.map((entry) => entry.id))}
          >
            {decide.isPending
              ? "正在決定…"
              : isLive
                ? "已決定這次冒險"
                : "決定這次冒險"}
          </Button>
          <p className="mt-2 text-center text-xs leading-relaxed text-muted">
            決定後，玩家打開自己的角色卡即可看到隊友的生命、能量、壓力。
          </p>
        </div>
      ) : null}
    </div>
  );
}

function elementIcon(name: string) {
  if (name.includes("火")) return Flame;
  if (name.includes("機")) return Cog;
  if (name.includes("土")) return Mountain;
  return Sparkles;
}

function PartyCard({
  entry,
  character,
  loading,
  error,
  dense,
}: {
  entry: RosterEntry;
  character?: Character;
  loading: boolean;
  error: boolean;
  dense: boolean;
}) {
  const penalty = character ? armorPenalty(character.armors) : 0;
  const specialties = (character?.specialties ?? [])
    .map((s) => s.value)
    .filter(Boolean);
  const traits = (character?.traits ?? []).filter(Boolean);
  const ElementIcon = character ? elementIcon(character.elementName) : Sparkles;
  const showElement = Boolean(
    character && (character.elementName || character.elementProficiency > 0),
  );

  return (
    <article className={cn("panel h-full", dense ? "p-2" : "p-3")}>
      <div className="flex items-center gap-2">
        <FileFrame
          compact
          className={cn(
            "shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated",
            dense ? "size-10" : "size-14",
          )}
        >
          {entry.portrait ? (
            <img
              src={entry.portrait}
              alt=""
              className={cn(
                "object-cover object-top outline outline-1 -outline-offset-1 outline-fg/15",
                dense ? "size-10" : "size-14",
              )}
            />
          ) : (
            <div
              className={cn(
                "flex items-center justify-center font-serif text-subtle",
                dense ? "size-10 text-base" : "size-14 text-xl",
              )}
            >
              {(entry.name || entry.id).slice(0, 1)}
            </div>
          )}
        </FileFrame>
        <div className="min-w-0 flex-1">
          <Link to="/c/$id" params={{ id: entry.id }} className="block min-w-0">
            <p className={cn("truncate font-serif leading-tight", dense ? "text-sm" : "text-base")}>
              {character?.name || entry.name}
            </p>
            {showElement ? (
              <p className="mt-0.5 flex items-center gap-1 font-serif text-xs leading-none text-fg">
                <ElementIcon className={cn("shrink-0 text-accent", dense ? "size-3" : "size-3.5")} />
                <span className="truncate">{character?.elementName || "—"}</span>
                <span className="tabular-nums">{character?.elementProficiency}</span>
              </p>
            ) : (
              <p className="kicker mt-0.5 truncate">檔案 {entry.id}</p>
            )}
          </Link>
        </div>
      </div>
      <div className={dense ? "mt-2" : "mt-3"}>
        {loading && <p className="text-sm text-muted">正在讀取卷宗…</p>}
        {error && <p className="text-sm text-hp">讀取失敗，稍後會再試。</p>}
        {character && (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              <VitalLine resource={character.hp} tone="hp" dense={dense} />
              <VitalLine resource={character.energy} tone="energy" dense={dense} />
              <VitalLine resource={character.stress} tone="stress" dense={dense} />
            </div>
            {character.attributes.length > 0 && (
              <GlanceBlock label="基本能力" dense={dense} hideLabel={dense}>
                <div className="grid grid-cols-6 gap-0.5">
                  {character.attributes.map((attr) => {
                    const skill = attr.skillName || attr.name;
                    const wound = woundSkillDelta(skill, character.partMarks);
                    const shown = effectiveSkill(skill, attr.skillValue, penalty) + wound;
                    const affected = armorAffectsSkill(skill) || wound !== 0;
                    return (
                      <div key={skill || attr.name} className="min-w-0 text-center">
                        <p className="truncate text-xs text-muted">
                          {dense ? skill.slice(0, 1) : skill}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 font-serif tabular-nums leading-none",
                            dense ? "text-xs" : "text-sm",
                            affected && (penalty < 0 || wound < 0) && "text-weak-fg",
                            affected && penalty > 0 && wound === 0 && "text-strong-fg",
                          )}
                        >
                          {shown}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </GlanceBlock>
            )}
            {traits.length > 0 && (
              <GlanceBlock label="性格" dense={dense} hideLabel={dense}>
                <div className="flex flex-wrap gap-1">
                  {traits.map((t) => (
                    <span
                      key={t}
                      className={cn(
                        "glance-chip max-w-full rounded-[var(--radius-xs)] bg-elevated font-serif text-fg",
                        dense ? "px-1 py-0.5" : "px-1.5 py-0.5",
                      )}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </GlanceBlock>
            )}
            {(specialties.length > 0 || character.weakness?.name) && (
              <div className={cn("grid grid-cols-2", dense ? "mt-1.5 gap-1" : "mt-2 gap-2")}>
                <div className="min-w-0">
                  <p className={cn("kicker", dense && "sr-only")}>專長</p>
                  <div className={cn("flex flex-wrap gap-1", dense ? "mt-0" : "mt-1")}>
                    {specialties.length > 0 ? (
                      specialties.map((s) => (
                        <span
                          key={s}
                          className={cn(
                            "glance-chip max-w-full rounded-[var(--radius-xs)] bg-strong text-strong-fg",
                            dense ? "px-1 py-0.5" : "px-1.5 py-0.5",
                          )}
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="glance-chip text-subtle">無</span>
                    )}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className={cn("kicker", dense && "sr-only")}>弱點</p>
                  <div className={dense ? "mt-0" : "mt-1"}>
                    {character.weakness?.name ? (
                      <span
                        className={cn(
                          "glance-chip inline-flex max-w-full rounded-[var(--radius-xs)] bg-weak text-weak-fg",
                          dense ? "px-1 py-0.5" : "px-1.5 py-0.5",
                        )}
                      >
                        {character.weakness.name}
                      </span>
                    ) : (
                      <span className="glance-chip text-subtle">無</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}

function GlanceBlock({
  label,
  children,
  dense,
  hideLabel,
}: {
  label: string;
  children: ReactNode;
  dense?: boolean;
  hideLabel?: boolean;
}) {
  return (
    <div className={dense ? "mt-1.5" : "mt-2"}>
      <p className={cn("kicker", hideLabel && "sr-only")}>{label}</p>
      <div className={hideLabel ? "mt-0" : "mt-1"}>{children}</div>
    </div>
  );
}

function VitalLine({
  resource,
  tone,
  dense,
}: {
  resource: Resource;
  tone: "hp" | "energy" | "stress";
  dense?: boolean;
}) {
  const max = Math.max(resource.max, 1);
  const ratio = Math.min(1, Math.max(0, resource.current / max));
  const bar = tone === "hp" ? "bg-hp" : tone === "energy" ? "bg-energy" : "bg-stress";
  return (
    <div className="min-w-0">
      {dense ? (
        <p className="sr-only">{resource.label}</p>
      ) : (
        <p className="truncate text-xs text-muted">{resource.label}</p>
      )}
      <p
        className={cn(
          "font-serif tabular-nums leading-none text-fg",
          dense ? "text-xs" : "mt-0.5 text-base",
        )}
      >
        {resource.current}
        <span className="text-xs text-subtle">/{resource.max}</span>
      </p>
      <div className="mt-1 h-1 overflow-hidden bg-bg">
        <div className={cn("h-full", bar)} style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}
