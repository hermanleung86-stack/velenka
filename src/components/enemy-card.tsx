import { Check } from "lucide-react";
import { FileFrame } from "@/components/chrome";
import { cn } from "@/lib/utils";
import type { Enemy, EnemyFact } from "@/lib/sheet/types";

const HEADER_KEYS = new Set(["affiliation", "melee", "ranged", "dodge", "hp"]);

function keyOf(label: string): string {
  if (/^陣營$|^所屬$/.test(label)) return "affiliation";
  if (/^近戰$/.test(label)) return "melee";
  if (/^遠程$|^遠距$/.test(label)) return "ranged";
  if (/^回避$|^迴避$/.test(label)) return "dodge";
  if (/^生命力$|^生命$|^HP$/i.test(label)) return "hp";
  if (/^弱點$/.test(label)) return "weakness";
  if (/^特殊$/.test(label)) return "special";
  if (/^簡介$|^描述$|^背景$/.test(label)) return "bio";
  return label;
}

function restFields(enemy: Enemy): EnemyFact[] {
  const fromSheet = enemy.fields.filter((f) => !HEADER_KEYS.has(keyOf(f.label)));
  if (fromSheet.length > 0) return fromSheet;
  const fallback: EnemyFact[] = [];
  if (enemy.weakness) fallback.push({ label: "弱點", value: enemy.weakness });
  if (enemy.special) fallback.push({ label: "特殊", value: enemy.special });
  if (enemy.bio) fallback.push({ label: "簡介", value: enemy.bio });
  for (const fact of enemy.facts) fallback.push(fact);
  for (const a of enemy.abilities) {
    if (a.name === "特殊") continue;
    fallback.push({ label: a.name, value: a.desc });
  }
  return fallback;
}

export function EnemyCard({
  enemy,
  selected,
  selectable = false,
  onToggle,
}: {
  enemy: Enemy;
  selected?: boolean;
  selectable?: boolean;
  onToggle?: () => void;
}) {
  const rest = restFields(enemy);
  const combat = [
    enemy.melee && { label: "近戰", value: enemy.melee },
    enemy.ranged && { label: "遠程", value: enemy.ranged },
    enemy.dodge && { label: "回避", value: enemy.dodge },
  ].filter(Boolean) as { label: string; value: string }[];
  const hp =
    enemy.hp.max > 0 || enemy.hp.current > 0
      ? String(enemy.hp.max || enemy.hp.current)
      : "";
  const faction = enemy.affiliation || enemy.occupation;

  return (
    <article className={cn("slip enemy-slip", selected && "is-on")}>
      <p className="slip-index">EN-{enemy.id.slice(0, 12)}</p>
      <div className="flex items-start gap-3">
        {selectable ? (
          <button
            type="button"
            aria-pressed={selected}
            aria-label={selected ? `隱藏 ${enemy.name}` : `公開 ${enemy.name}`}
            onClick={onToggle}
            className={cn(
              "mt-1 flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border",
              selected ? "border-fg bg-accent text-accent-fg" : "border-border text-subtle",
            )}
          >
            {selected ? <Check className="size-4" /> : null}
          </button>
        ) : null}
        <FileFrame
          compact
          className="h-24 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-elevated"
        >
          {enemy.portrait ? (
            <img
              src={enemy.portrait}
              alt=""
              className="size-full object-cover object-top outline outline-1 -outline-offset-1 outline-fg/15"
            />
          ) : (
            <div className="flex size-full items-center justify-center font-serif text-xl text-subtle">
              {enemy.name.slice(0, 1)}
            </div>
          )}
        </FileFrame>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg leading-tight">{enemy.name}</p>
          {faction ? (
            <p className="mt-1">
              <span className="stamp">{faction}</span>
            </p>
          ) : null}
          {hp ? (
            <p className="mt-2">
              <span className="kicker block">生命力</span>
              <span className="mt-0.5 block font-serif text-xl tabular-nums leading-none text-hp">
                {hp}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {combat.length > 0 ? (
        <div className="enemy-combat mt-3">
          {combat.map((item) => (
            <p key={item.label} className="min-w-0 rounded-[var(--radius-xs)] bg-elevated px-2 py-2">
              <span className="kicker block">{item.label}</span>
              <span className="mt-1 block font-serif text-lg tabular-nums leading-none">
                {item.value}
              </span>
            </p>
          ))}
        </div>
      ) : null}

      {rest.length > 0 ? (
        <dl className="enemy-dossier mt-3 space-y-2.5">
          {rest.map((f) => (
            <div key={f.label}>
              <dt className="kicker">{f.label}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-fg">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </article>
  );
}
