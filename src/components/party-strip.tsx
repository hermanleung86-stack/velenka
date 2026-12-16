import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import { FileFrame } from "@/components/chrome";
import { StickyPortrait } from "@/components/sticky-portrait";
import { cn } from "@/lib/utils";
import { loadPartyLiveFn, type PartyLiveMate } from "@/lib/sheet/server";
import { readHudOpen, writeHudOpen } from "@/lib/party";
import type { Character, Resource } from "@/lib/sheet/types";
import { useLiveInterval } from "@/lib/live-interval";
import { PLAY_SYNC_MS } from "@/lib/sheet/types";

function sameId(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function mateFromCharacter(id: string, tabId: string, character: Character): PartyLiveMate {
  return {
    id,
    tabId: character.tabId || tabId,
    name: character.name,
    portrait: character.wornZoom || character.zoomPortrait || character.portrait,
    hp: character.hp,
    energy: character.energy,
    stress: character.stress,
    origin: character.origin || "",
    occupation: character.occupation || "",
    traits: (character.traits ?? []).filter(Boolean).slice(0, 4),
    elementName: character.elementName || "",
    elementIcon: character.elementIcon || "",
    updatedAt: Date.now(),
  };
}

export function PartyStrip({
  selfId,
  selfCharacter,
}: {
  selfId: string;
  selfCharacter?: Character;
}) {
  const [open, setOpen] = useState(false);
  const live = useLiveInterval(PLAY_SYNC_MS);

  useEffect(() => {
    setOpen(readHudOpen());
  }, []);

  const party = useQuery({
    queryKey: ["party-live"],
    queryFn: () => loadPartyLiveFn(),
    refetchInterval: live,
    refetchIntervalInBackground: false,
    staleTime: 0,
    placeholderData: (prev) => prev,
  });

  const self = selfId.trim();
  const mates = (party.data ?? []).map((mate) => {
    const mine =
      sameId(mate.tabId, self) ||
      sameId(mate.id, self) ||
      (selfCharacter ? sameId(mate.name, selfCharacter.name) : false);
    if (mine && selfCharacter) {
      return mateFromCharacter(mate.id, mate.tabId, selfCharacter);
    }
    return mate;
  });
  const inParty = mates.some(
    (mate) =>
      sameId(mate.id, self) ||
      sameId(mate.tabId, self) ||
      sameId(mate.name, self),
  );

  if (!inParty || mates.length === 0) return null;

  function toggle() {
    const next = !open;
    setOpen(next);
    writeHudOpen(next);
  }

  return (
    <section
      data-party-strip={open ? "open" : "min"}
      className="min-w-0 border-t border-border bg-surface/80 px-3 py-1.5"
    >
      <div className="flex items-center gap-2">
        <p className={cn("kicker truncate", open ? "min-w-0 flex-1" : "shrink-0")}>
          {open ? `這次冒險 · ${mates.length} 人` : `隊友 ${mates.length}`}
        </p>
        {open ? null : (
          <ul className="flex min-w-0 flex-1 justify-end -space-x-1.5 pr-1">
            {mates.map((mate) => {
              const mine = sameId(mate.tabId, self) || sameId(mate.id, self);
              return (
                <li key={mate.tabId || mate.id}>
                  <span
                    className={cn(
                      "flex size-6 overflow-hidden rounded-full bg-elevated",
                      mine && "ring-1 ring-fg",
                    )}
                  >
                    <StickyPortrait
                      id={mate.tabId}
                      src={mate.portrait}
                      alt=""
                      fallback={mate.name}
                      className="size-6 object-cover object-top"
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "收合隊友列" : "展開隊友列"}
          onClick={toggle}
          className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-fg hover:bg-elevated"
        >
          {open ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </button>
      </div>
      {open ? (
        <ul className="mt-1 grid grid-cols-2 gap-2 pb-1 min-[768px]:grid-cols-6">
          {mates.map((mate) => {
            const mine = sameId(mate.tabId, self) || sameId(mate.id, self);
            return (
              <li key={mate.tabId || mate.id} className="min-w-0">
                <MateCard mate={mate} mine={mine} />
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function MateCard({ mate, mine }: { mate: PartyLiveMate; mine: boolean }) {
  const rank = mate.origin || mate.occupation;
  const traits = (mate.traits ?? []).filter(Boolean).slice(0, 4);
  const elementName = mate.elementName || "";
  const elementMark =
    mate.elementIcon && mate.elementIcon !== elementName
      ? mate.elementIcon
      : "";
  const slip = "whitespace-nowrap text-[10px] leading-tight tracking-tight";
  const body = (
    <>
      <div className="w-[4.25rem] shrink-0 min-[768px]:w-11">
        <FileFrame
          compact
          className="aspect-square w-full overflow-hidden rounded-[var(--radius-sm)] bg-elevated min-[768px]:size-11"
        >
          <StickyPortrait
            id={mate.tabId}
            src={mate.portrait}
            alt=""
            fallback={mate.name}
            className="size-full object-cover object-top outline outline-1 -outline-offset-1 outline-fg/15"
          />
        </FileFrame>
        {rank ? (
          <p className={cn("mt-1 truncate text-center text-muted min-[768px]:hidden", slip)}>
            {rank}
          </p>
        ) : null}
        {elementName || elementMark ? (
          <p className={cn("mt-0.5 truncate text-center text-fg min-[768px]:hidden", slip)}>
            {elementMark ? `${elementMark} ` : ""}
            {elementName}
          </p>
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-sm leading-tight min-[768px]:text-xs">
          {mate.name}
          {mine ? <span className="kicker ml-1">自己</span> : null}
        </p>
        {rank || elementName ? (
          <p className={cn("mt-0.5 hidden truncate text-muted min-[768px]:block", slip)}>
            {[rank, elementMark, elementName].filter(Boolean).join(" ")}
          </p>
        ) : null}
        <div className="mt-1 grid grid-cols-3 gap-1">
          <MiniVital resource={mate.hp} tone="hp" />
          <MiniVital resource={mate.energy} tone="energy" />
          <MiniVital resource={mate.stress} tone="stress" />
        </div>
        {traits.length > 0 ? (
          <ul className="mt-1.5 grid grid-cols-2 gap-x-1.5 gap-y-0.5 min-[768px]:mt-1 min-[768px]:flex min-[768px]:flex-wrap min-[768px]:gap-x-1.5">
            {traits.map((trait) => (
              <li key={trait} className={cn("text-fg", slip)}>
                {trait}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  );

  const shell = cn(
    "flex h-full w-full min-w-0 items-start gap-1.5 rounded-[var(--radius-lg)] bg-elevated p-2 shadow-[var(--shadow-border)] min-[768px]:gap-1.5 min-[768px]:p-1.5",
    mine && "ring-1 ring-fg/30",
  );

  if (mine) {
    return (
      <div className={shell} aria-current="true">
        {body}
      </div>
    );
  }

  return (
    <Link to="/c/$id" params={{ id: mate.tabId }} className={shell}>
      {body}
    </Link>
  );
}

function MiniVital({
  resource,
  tone,
}: {
  resource: Resource;
  tone: "hp" | "energy" | "stress";
}) {
  const max = Math.max(resource?.max ?? 0, 1);
  const current = resource?.current ?? 0;
  const ratio = Math.min(1, Math.max(0, current / max));
  const bar =
    tone === "hp" ? "bg-hp" : tone === "energy" ? "bg-energy" : "bg-stress";
  return (
    <div className="min-w-0">
      <p className="truncate text-xs leading-none text-muted">{resource?.label ?? ""}</p>
      <p className="mt-0.5 truncate font-serif text-xs tabular-nums leading-none text-fg">
        {current}
        <span className="text-subtle">/{resource?.max ?? 0}</span>
      </p>
      <div className="mt-1 h-1 overflow-hidden bg-bg">
        <div className={cn("h-full", bar)} style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}
