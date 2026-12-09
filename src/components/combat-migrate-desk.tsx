import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { commitCombatMigrationFn, previewCombatMigrationFn } from "@/lib/sheet/combat-migrate-server";
import { ARMOR_TABLE, WEAPONS } from "@/lib/sheet/gear";

type GearDraft = {
  weapons: Record<string, string>;
  armorAp: string;
  shield: "" | "small" | "medium" | "large";
  confirmZero: boolean;
};

const emptyDraft = (): GearDraft => ({ weapons: {}, armorAp: "", shield: "", confirmZero: false });

export function CombatMigrateDesk() {
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ["combat-migrate"],
    queryFn: () => previewCombatMigrationFn({ data: { clerkPin: ADMIN_PIN } }),
  });
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [gear, setGear] = useState<Record<string, GearDraft>>({});
  const rows = preview.data ?? [];

  const commit = useMutation({
    mutationFn: () => {
      const ids = rows.filter((row) => picked[row.id] && row.status !== "already" && row.status !== "dead" && row.status !== "anomaly").map((row) => row.id);
      const confirmZero = ids.filter((id) => gear[id]?.confirmZero);
      const choices: Record<string, { weapons: { name: string; templateId: string }[]; armorAp: number | null; shield: "small" | "medium" | "large" | null }> = {};
      for (const id of ids) {
        const draft = gear[id] ?? emptyDraft();
        const row = rows.find((item) => item.id === id);
        choices[id] = {
          weapons: (row?.unmapped ?? [])
            .filter((item) => item.kind === "weapon" && draft.weapons[item.name])
            .map((item) => ({ name: item.name, templateId: draft.weapons[item.name] })),
          armorAp: draft.armorAp === "" ? null : Number(draft.armorAp),
          shield: draft.shield || null,
        };
      }
      return commitCombatMigrationFn({ data: { clerkPin: ADMIN_PIN, ids, confirmZero, gear: choices } });
    },
    onSuccess: (result) => {
      const wrote = result.results.filter((row) => row.applied).length;
      const skipped = result.results.length - wrote;
      toast.success(`已備份 ${result.backup.people} 張。遷移 ${wrote} 張，跳過 ${skipped} 張。`);
      setPicked({});
      void queryClient.invalidateQueries({ queryKey: ["combat-migrate"] });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "沒有遷移"),
  });

  function draftOf(id: string) {
    return gear[id] ?? emptyDraft();
  }

  return (
    <FoldSection title="戰鬥規則遷移" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        只遷移勾選的角色。先備份再寫入。已遷移的不會再轉一次。舊武器和護甲不會自動對上新目錄，沒選的就留在舊欄。
      </p>
      {preview.isPending ? <p className="text-sm text-muted">正在讀角色…</p> : null}
      {preview.isError ? <p className="text-sm text-weak-fg">讀不到遷移預覽。</p> : null}
      <div className="space-y-3">
        {rows.map((row) => {
          const draft = draftOf(row.id);
          const blocked = row.status === "already" || row.status === "dead" || row.status === "anomaly";
          return (
            <article key={row.id} className="slip">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  disabled={blocked}
                  checked={Boolean(picked[row.id])}
                  onChange={(event) => setPicked((current) => ({ ...current, [row.id]: event.target.checked }))}
                />
                <span>
                  <span className="font-serif text-base">{row.name}</span>
                  <span className="mt-1 block text-sm text-muted">
                    生命 {row.oldCurrent ?? "—"}/{row.oldMax ?? "—"} → {row.suggestedCurrent ?? "—"}/{row.newMax}
                    {row.initiativeNext == null ? "" : ` · 先攻 ${row.initiativeOld} → ${row.initiativeNext}`}
                    {` · 移動 ${row.moveOld} → ${row.moveNext}`}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted">{row.note}</span>
                </span>
              </label>
              {row.skills.length > 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  技能改讀基本屬性：
                  {row.skills.map((skill) => `${skill.name} ${skill.oldSkill}→${skill.base}`).join("、")}
                </p>
              ) : null}
              {row.status === "gm-confirm" ? (
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.confirmZero}
                    onChange={(event) => setGear((current) => ({ ...current, [row.id]: { ...draft, confirmZero: event.target.checked } }))}
                  />
                  確認總生命變成 0
                </label>
              ) : null}
              {row.unmapped.length > 0 ? (
                <div className="mt-2 space-y-2">
                  {row.unmapped.filter((item) => item.kind === "weapon").map((item) => (
                    <label key={item.name} className="block text-xs text-muted">
                      {item.name} 對應已確認武器
                      <select
                        className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                        value={draft.weapons[item.name] ?? ""}
                        onChange={(event) => setGear((current) => ({
                          ...current,
                          [row.id]: { ...draft, weapons: { ...draft.weapons, [item.name]: event.target.value } },
                        }))}
                      >
                        <option value="">不轉換</option>
                        {WEAPONS.filter((weapon) => weapon.kind !== "unarmed").map((weapon) => (
                          <option key={weapon.id} value={weapon.id}>{weapon.name} · 傷害 {weapon.damage} · 破甲 {weapon.pierce} · {weapon.zone} · {weapon.attacks} 次</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label className="block text-xs text-muted">
                    新護甲 AP（不選就沒有護甲）
                    <select
                      className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                      value={draft.armorAp}
                      onChange={(event) => setGear((current) => ({ ...current, [row.id]: { ...draft, armorAp: event.target.value } }))}
                    >
                      <option value="">不轉換</option>
                      {ARMOR_TABLE.map((armor) => <option key={armor.ap} value={armor.ap}>AP {armor.ap} · Temp {armor.temp}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs text-muted">
                    盾
                    <select
                      className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                      value={draft.shield}
                      onChange={(event) => setGear((current) => ({
                        ...current,
                        [row.id]: { ...draft, shield: event.target.value as GearDraft["shield"] },
                      }))}
                    >
                      <option value="">不轉換</option>
                      <option value="small">小盾</option>
                      <option value="medium">中盾</option>
                      <option value="large">大盾</option>
                    </select>
                  </label>
                  <p className="text-xs leading-relaxed text-muted">{row.unmapped.map((item) => item.name).join("、")} 仍留在舊欄。</p>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      <button
        type="button"
        disabled={commit.isPending || !rows.some((row) => picked[row.id])}
        onClick={() => commit.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
      >
        備份並遷移勾選的角色
      </button>
    </FoldSection>
  );
}
