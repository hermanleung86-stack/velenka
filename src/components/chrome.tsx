import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { GmLine } from "@/components/gm-line";
import { cn } from "@/lib/utils";

export function FileFrame({
  children,
  className,
  tone = "paper",
  compact = false,
}: {
  children: ReactNode;
  className?: string;
  tone?: "paper" | "photo";
  compact?: boolean;
}) {
  const mark = tone === "photo" ? "border-photo-fg/45" : "border-fg/28";
  return (
    <div className={cn("relative", className)}>
      {children}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute",
          compact ? "inset-1.5" : "inset-2.5",
        )}
      >
        <span
          className={cn(
            "absolute left-0 top-0 border-l border-t",
            compact ? "h-2 w-2" : "h-3 w-3",
            mark,
          )}
        />
        <span
          className={cn(
            "absolute right-0 top-0 border-r border-t",
            compact ? "h-2 w-2" : "h-3 w-3",
            mark,
          )}
        />
        <span
          className={cn(
            "absolute bottom-0 left-0 border-b border-l",
            compact ? "h-2 w-2" : "h-3 w-3",
            mark,
          )}
        />
        <span
          className={cn(
            "absolute bottom-0 right-0 border-b border-r",
            compact ? "h-2 w-2" : "h-3 w-3",
            mark,
          )}
        />
      </span>
    </div>
  );
}

export function SectionLabel({
  children,
  icon: Icon,
}: {
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex items-center gap-3 pt-1">
      {Icon ? <Icon className="size-3.5 shrink-0 text-subtle" /> : null}
      <p className="kicker shrink-0">{typeof children === "string" ? <GmLine id={`sec.${children}`} fallback={children} /> : children}</p>
      <span className="h-px min-w-0 flex-1 bg-border" />
    </div>
  );
}

export const INSERT_KIND = {
  overview: "dossier",
  stats: "skills",
  gear: "inventory",
  magic: "spells",
  traits: "traits",
  bonds: "bonds",
  journal: "journal",
  other: "journal",
  enemies: "intel",
} as const;

export type InsertKind = (typeof INSERT_KIND)[keyof typeof INSERT_KIND];

const INSERT_META: Record<InsertKind, { en: string; zh: string }> = {
  dossier: { en: "USER ID", zh: "用戶ID" },
  skills: { en: "SKILL SLIP", zh: "能力單據" },
  inventory: { en: "GEAR SLIP", zh: "裝備單據" },
  spells: { en: "SPELL SLIP", zh: "術式單據" },
  traits: { en: "TRAIT SLIP", zh: "特性單據" },
  bonds: { en: "BOND SLIP", zh: "關係單據" },
  journal: { en: "MISSION SLIP", zh: "任務單據" },
  intel: { en: "INTEL SLIP", zh: "資料單據" },
};

export function FolderInsert({
  kind,
  children,
  en,
  zh,
}: {
  kind: InsertKind;
  children: ReactNode;
  en?: string;
  zh?: string;
}) {
  const meta = INSERT_META[kind];
  return (
    <div className="folder-insert" data-type="md">
      <div className="folder-insert-head">
        <p className="kicker">{en ?? meta.en}</p>
        <p className="folder-insert-head-zh">{zh ?? meta.zh}</p>
      </div>
      {children}
    </div>
  );
}

export function Slip({
  index,
  children,
  className,
}: {
  index: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <article className={cn("slip", className)}>
      {index ? <p className="slip-index">{index}</p> : null}
      {children}
    </article>
  );
}
