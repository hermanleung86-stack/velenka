import type { ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { GmLine } from "@/components/gm-line";
import { activeElements, elementSkill, SPELL_REACH, spellReach, type ElementSchool } from "@/lib/sheet/elements";
import { saveSchoolFn } from "@/lib/sheet/spell-book";
import { cn } from "@/lib/utils";
import { EditableText } from "./editable";

export function SpellCard({
  rank,
  name,
  facts,
  desc,
  more,
  extra,
}: {
  rank: string;
  name: ReactNode;
  facts: ReactNode;
  desc: ReactNode;
  more?: string;
  extra?: ReactNode;
}) {
  const note = more?.trim() || "";
  return (
    <article className="slip">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 flex-1 font-serif text-lg leading-tight">{name}</h3>
        <span className="mt-0.5 shrink-0 rounded-full bg-elevated px-2 py-0.5 text-[11px] text-muted">{rank}</span>
      </div>
      <div className="mt-2">{facts}</div>
      <div className="mt-2">{desc}</div>
      {note || extra ? (
        <details className="mt-2 border-t border-border pt-2">
          <summary data-gm-skip="" className="cursor-pointer text-sm text-muted">
            補充資料
          </summary>
          {note ? <p className="mt-2 text-sm leading-relaxed text-muted">{note}</p> : null}
          {extra ? <div className="mt-2">{extra}</div> : null}
        </details>
      ) : null}
    </article>
  );
}

export function SpellFacts({
  name,
  proficiency,
  editing,
}: {
  name: string;
  proficiency: number;
  editing: boolean;
}) {
  const queryClient = useQueryClient();
  const skill = elementSkill(name);
  const cast = skill?.cast?.trim() || "";
  const harm = skill?.harm?.trim() || "";
  const cost = skill?.cost?.trim() || "";
  const reach = spellReach(skill?.reach);
  const save = useMutation({
    mutationFn: (patch: { cast?: string; harm?: string; cost?: string; reach?: string }) => {
      const schools = activeElements();
      const index = schools.findIndex((school) => [...school.cantrips, ...school.spells].some((row) => row.name === name));
      const school = schools[index];
      if (!school || index < 0) throw new Error("找不到這條術式");
      const next: ElementSchool = {
        ...school,
        cantrips: school.cantrips.map((row) => (row.name === name ? { ...row, ...patch } : row)),
        spells: school.spells.map((row) => (row.name === name ? { ...row, ...patch } : row)),
      };
      return saveSchoolFn({ data: { index, school: next } });
    },
    onSuccess: (next) => {
      queryClient.setQueryData(["spell-book"], next);
    },
    onError: () => toast.error("術式沒有保存"),
  });
  const box = "mt-1 h-8 w-full rounded-[var(--radius-xs)] border border-border bg-bg px-2 text-sm outline-none";
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-[var(--radius-sm)] bg-elevated px-2 py-2">
        <GmLine id="spell.cast" fallback="熟練" className="kicker" />
        {editing ? (
          <input
            aria-label="熟練"
            defaultValue={cast}
            placeholder={String(proficiency)}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value === cast) return;
              save.mutate({ cast: value });
            }}
            className={box}
          />
        ) : (
          <p className="mt-0.5 font-serif text-lg tabular-nums leading-none">{cast || proficiency}</p>
        )}
      </div>
      <div className="rounded-[var(--radius-sm)] bg-elevated px-2 py-2">
        <GmLine id="spell.harm" fallback="傷害" className="kicker" />
        {editing ? (
          <input
            aria-label="大概傷害"
            defaultValue={harm}
            placeholder="—"
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value === harm) return;
              save.mutate({ harm: value });
            }}
            className={box}
          />
        ) : (
          <p className="mt-0.5 text-sm leading-snug">{harm || "—"}</p>
        )}
      </div>
      <div className="rounded-[var(--radius-sm)] bg-elevated px-2 py-2">
        <GmLine id="spell.cost" fallback="消耗" className="kicker" />
        {editing ? (
          <input
            aria-label="消耗"
            defaultValue={cost}
            placeholder="—"
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value === cost) return;
              save.mutate({ cost: value });
            }}
            className={box}
          />
        ) : (
          <p className="mt-0.5 text-sm leading-snug">{cost || "—"}</p>
        )}
      </div>
      <div className="rounded-[var(--radius-sm)] bg-elevated px-2 py-2">
        <GmLine id="spell.reach" fallback="距離" className="kicker" />
        {editing ? (
          <select
            aria-label="距離"
            value={reach}
            onChange={(event) => {
              const value = event.target.value;
              if (value === reach) return;
              save.mutate({ reach: value });
            }}
            className={box}
          >
            <option value="">未選</option>
            {SPELL_REACH.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-0.5 text-sm leading-snug">{reach || "—"}</p>
        )}
      </div>
    </div>
  );
}

export function SpellBoost({
  title,
  unlocked,
  editing,
  text,
  onToggle,
  onText,
}: {
  title: string;
  unlocked: boolean;
  editing: boolean;
  text: string;
  onToggle: () => void;
  onText: (value: string) => void;
}) {
  return (
    <div className="rounded-[var(--radius-sm)] bg-elevated px-2 py-1.5">
      <div className="flex items-center justify-between gap-1">
        <GmLine id={`spell.boost.${title}`} fallback={title} className="text-subtle" />
        <button
          type="button"
          data-gm-skip=""
          disabled={!editing}
          onClick={onToggle}
          className={cn(
            "h-7 rounded-full px-2 text-[11px]",
            unlocked ? "bg-fg text-bg" : "bg-bg text-muted",
            !editing && "opacity-80",
          )}
        >
          {unlocked ? "已解鎖" : "未解鎖"}
        </button>
      </div>
      {unlocked ? (
        <EditableText editing={editing} value={text} onChange={onText} className="mt-1" />
      ) : (
        <p className="mt-1 text-[11px] text-subtle">{editing ? "打開上面的開關才會給玩家看效果。" : "尚未解鎖"}</p>
      )}
    </div>
  );
}
