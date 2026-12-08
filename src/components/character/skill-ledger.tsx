import type { Character } from "@/lib/sheet/types";
import { armorAffectsSkill, formatPenalty } from "@/lib/sheet/catalog";
import { breakPenaltyFor, hasBurstAdvantage } from "@/lib/sheet/stress-break";
import { baseAttributeValue } from "@/lib/sheet/hp-rules";
import {
  cycleSkillTone,
  formatMod,
  skillLabel,
  skillTone,
  skillTotal,
} from "@/lib/sheet/skills";
import { attributeSkillPool, tempForAttribute, usesBaseAttributeSkills } from "@/lib/sheet/sheet-play";
import { cn } from "@/lib/utils";
import { EditableNumber } from "./editable";

export function SkillLedger({
  character,
  penalty,
  editing,
  onPatch,
}: {
  character: Character;
  penalty: number;
  editing: boolean;
  onPatch: (updater: (current: Character) => Character) => void;
}) {
  const newSkills = usesBaseAttributeSkills(character);
  const groups = character.attributes.map((attr) => {
    const skillName = attr.skillName || attr.name;
    const gearTemp = newSkills ? tempForAttribute(character, skillName) : 0;
    const legacy = newSkills ? 0 : penalty;
    const temp = newSkills ? gearTemp : armorAffectsSkill(skillName) ? legacy : 0;
    const shown = attributeSkillPool(character, attr, legacy);
    const burst = breakPenaltyFor(skillLabel(skillName), character.stressBreaks);
    return {
      key: skillName,
      title: attr.name,
      skill: skillLabel(skillName),
      base: attr.skillValue,
      attrBase: baseAttributeValue(attr),
      value: shown + burst,
      burst,
      temp,
      tone: skillTone(skillName, character),
      specs: attr.specialties.map((s) => {
        const tone = skillTone(s, character);
        const name = skillLabel(s);
        const specBurst = breakPenaltyFor(name, character.stressBreaks);
        return {
          key: `${skillName}-${s}`,
          raw: s,
          name,
          value: skillTotal(shown, tone) + specBurst + (character.downtime?.skillBank?.[s] ?? 0),
          tone,
          burst: specBurst,
          adv: hasBurstAdvantage(name, character.stressBreaks),
        };
      }),
    };
  });
  if (groups.length === 0) return <p className="text-sm text-muted">還沒有技能資料。</p>;
  return (
    <div className="skill-ledger slip">
      {editing ? <p className="mb-2 text-sm leading-relaxed text-muted">點技能切換：平常、專長 +3、弱點 −3。弱點可以有多個。數字是基礎值。</p> : null}
      {groups.map((group) => {
        const mod = formatMod(group.tone);
        const tempChip = group.temp ? formatPenalty(group.temp) : "";
        return (
          <section key={group.key} className="skill-ledger-group">
            <div className={cn("skill-ledger-attr", group.tone === "strong" && "is-strong", group.tone === "weak" && "is-weak")}>
              <button type="button" disabled={!editing} onClick={() => editing && onPatch((c) => cycleSkillTone(c, group.skill))} className="min-w-0 flex-1 text-left disabled:cursor-default">
                <p className="skill-ledger-attr-name">{group.skill}</p>
                {group.title && group.title !== group.skill ? <p className="skill-ledger-attr-sub">{group.title}</p> : null}
              </button>
              <p className="skill-ledger-value">
                {mod ? <span className="skill-ledger-mod">{mod}</span> : null}
                {tempChip ? <span className="skill-ledger-mod">{tempChip}</span> : null}
                {group.burst < 0 ? <span className="skill-ledger-mod">爆{group.burst}</span> : null}
                {editing ? (
                  <EditableNumber
                    editing
                    value={group.base}
                    onChange={(skillValue) =>
                      onPatch((c) => ({
                        ...c,
                        attributes: c.attributes.map((row) =>
                          (row.skillName || row.name) === group.key ? { ...row, skillValue, value: skillValue } : row,
                        ),
                      }))
                    }
                  />
                ) : (
                  newSkills ? group.attrBase : group.value
                )}
              </p>
            </div>
            {group.specs.length > 0 ? (
              <div className="skill-ledger-specs">
                {group.specs.map((row) => {
                  const specMod = formatMod(row.tone);
                  return (
                    <button
                      key={row.key}
                      type="button"
                      disabled={!editing}
                      onClick={() => editing && onPatch((c) => cycleSkillTone(c, row.raw))}
                      className={cn("skill-ledger-row is-spec w-full text-left disabled:cursor-default", row.tone === "strong" && "is-strong", row.tone === "weak" && "is-weak", row.burst < 0 && "is-weak")}
                    >
                      <p className="skill-ledger-name">{row.name}</p>
                      <p className="skill-ledger-value">
                        {specMod ? <span className="skill-ledger-mod">{specMod}</span> : null}
                        {tempChip ? <span className="skill-ledger-mod">{tempChip}</span> : null}
                        {row.burst < 0 ? <span className="skill-ledger-mod">爆{row.burst}</span> : null}
                        {row.adv ? <span className="skill-ledger-mod">優</span> : null}
                        {row.value}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
