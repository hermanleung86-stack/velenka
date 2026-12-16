import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { listSpellBookFn, saveSchoolFn } from "@/lib/sheet/spell-book";
import type { ElementSchool, ElementSkill } from "@/lib/sheet/elements";
import { SPELL_REACH, spellReach } from "@/lib/sheet/elements";

const area = "mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm leading-relaxed";

function emptySkill(): ElementSkill {
  return { name: "", desc: "", quick: "", expert: "", advanced: "", harm: "", cast: "", cost: "", reach: "" };
}

function SchoolEditor({
  school,
  onSave,
}: {
  school: ElementSchool;
  onSave: (school: ElementSchool) => void;
}) {
  const [draft, setDraft] = useState(school);
  useEffect(() => {
    setDraft(school);
  }, [school]);

  function setSkill(kind: "cantrips" | "spells", row: number, key: keyof ElementSkill, value: string) {
    const list = draft[kind].map((item, i) => (i === row ? { ...item, [key]: value } : item));
    setDraft({ ...draft, [kind]: list });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 min-[720px]:grid-cols-[4rem_8rem_1fr_1fr]">
        <input value={draft.icon} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} className="h-10 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center" />
        <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="h-10 rounded-[var(--radius-sm)] border border-border bg-bg px-2 font-serif" />
        <input value={draft.positive} onChange={(event) => setDraft({ ...draft, positive: event.target.value })} placeholder="正面" className="h-10 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
        <input value={draft.negative} onChange={(event) => setDraft({ ...draft, negative: event.target.value })} placeholder="負面" className="h-10 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
      </div>
      <textarea value={draft.hint} onChange={(event) => setDraft({ ...draft, hint: event.target.value })} placeholder="提示" rows={2} className={area} />
      {(["cantrips", "spells"] as const).map((kind) => (
        <FoldSection key={kind} title={kind === "cantrips" ? "戲法" : `一級法術 ${draft.spells.length}/6`} compact defaultOpen={false}>
          {draft[kind].map((skill, row) => (
            <article key={`${kind}-${row}`} className="rounded-[var(--radius-sm)] border border-border p-3">
              <div className="flex items-center gap-2">
                <input
                  value={skill.name}
                  onChange={(event) => setSkill(kind, row, "name", event.target.value)}
                  placeholder="名稱"
                  className="h-10 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-border bg-bg px-2 font-serif"
                />
                <button type="button" className="text-xs text-muted" onClick={() => setDraft({ ...draft, [kind]: draft[kind].filter((_, i) => i !== row) })}>
                  刪除
                </button>
              </div>
              <label className="mt-2 block text-[11px] text-muted">
                表上短句
                <textarea value={skill.desc} rows={2} onChange={(event) => setSkill(kind, row, "desc", event.target.value)} className={area} />
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="text-[11px] text-muted">
                  施法檢定
                  <input value={skill.cast ?? ""} placeholder="空＝熟練" onChange={(event) => setSkill(kind, row, "cast", event.target.value)} className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                </label>
                <label className="text-[11px] text-muted">
                  大概傷害
                  <input value={skill.harm ?? ""} onChange={(event) => setSkill(kind, row, "harm", event.target.value)} className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                </label>
                <label className="text-[11px] text-muted">
                  消耗
                  <input value={skill.cost ?? ""} placeholder="例如 1 電力" onChange={(event) => setSkill(kind, row, "cost", event.target.value)} className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm" />
                </label>
                <label className="text-[11px] text-muted">
                  距離
                  <select value={SPELL_REACH.includes(spellReach(skill.reach) as (typeof SPELL_REACH)[number]) ? spellReach(skill.reach) : ""} onChange={(event) => setSkill(kind, row, "reach", event.target.value)} className="mt-1 h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm">
                    <option value="">未選</option>
                    {SPELL_REACH.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {kind === "spells" ? (
                <div className="mt-2 grid gap-2 min-[720px]:grid-cols-2">
                  <label className="text-[11px] text-muted">
                    快速
                    <textarea value={skill.quick} rows={2} onChange={(event) => setSkill(kind, row, "quick", event.target.value)} className={area} />
                  </label>
                  <label className="text-[11px] text-muted">
                    精通
                    <textarea value={skill.expert} rows={2} onChange={(event) => setSkill(kind, row, "expert", event.target.value)} className={area} />
                  </label>
                </div>
              ) : null}
            </article>
          ))}
          <button
            type="button"
            disabled={kind === "spells" && draft.spells.length >= 6}
            className="h-10 rounded-[var(--radius-sm)] border border-border px-3 text-sm disabled:opacity-40"
            onClick={() => {
              if (kind === "spells" && draft.spells.length >= 6) return;
              setDraft({ ...draft, [kind]: [...draft[kind], emptySkill()] });
            }}
          >
            {kind === "cantrips" ? "加戲法" : draft.spells.length >= 6 ? "一級已滿 6 個" : "添加額外法術"}
          </button>
        </FoldSection>
      ))}
      <button type="button" onClick={() => onSave(draft)} className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
        保存這個系
      </button>
    </div>
  );
}

function spellDoc(schools: ElementSchool[]) {
  const lines: string[] = ["瓦倫卡術法設定", ""];
  for (const school of schools) {
    lines.push(`【${school.icon} ${school.name}】`);
    if (school.positive) lines.push(`正面：${school.positive}`);
    if (school.negative) lines.push(`負面：${school.negative}`);
    if (school.hint) lines.push(`提示：${school.hint}`);
    lines.push("");
    for (const [title, list] of [
      ["戲法", school.cantrips],
      ["一級", school.spells],
    ] as const) {
      list.forEach((skill, index) => {
        lines.push(`${title} ${index + 1}. ${skill.name || "未命名"}`);
        if (skill.desc) lines.push(`短句：${skill.desc}`);
        lines.push(`施法檢定：${skill.cast || "熟練"}`);
        lines.push(`大概傷害：${skill.harm || "無"}`);
        lines.push(`消耗：${skill.cost || "無"}`);
        lines.push(`距離：${skill.reach || "未選"}`);
        if (title === "一級") {
          lines.push(`快速：${skill.quick || "無"}`);
          lines.push(`精通：${skill.expert || "無"}`);
          if (skill.advanced) lines.push(`進階：${skill.advanced}`);
        }
        lines.push("");
      });
    }
  }
  return lines.join("\n");
}

function downloadSpellDoc(schools: ElementSchool[]) {
  const blob = new Blob([spellDoc(schools)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "velenka-spells.txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function SpellDesk() {
  const queryClient = useQueryClient();
  const book = useQuery({ queryKey: ["spell-book"], queryFn: () => listSpellBookFn() });
  const [index, setIndex] = useState(0);
  const save = useMutation({
    mutationFn: (input: { index: number; school: ElementSchool }) => saveSchoolFn({ data: input }),
    onSuccess: (next) => {
      queryClient.setQueryData(["spell-book"], next);
      toast.success("法術表已保存");
    },
    onError: () => toast.error("保存失敗"),
  });
  const schools = book.data ?? [];
  const current = schools[Math.min(index, Math.max(0, schools.length - 1))];

  return (
    <FoldSection title="法術表" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">按一個術系才展開。改完按保存。</p>
      <button
        type="button"
        disabled={schools.length === 0}
        onClick={() => downloadSpellDoc(schools)}
        className="h-10 rounded-[var(--radius-sm)] border border-border px-3 text-sm disabled:opacity-40"
      >
        下載全部術法設定
      </button>
      <div className="flex flex-wrap gap-1.5">
        {schools.map((school, i) => (
          <button
            key={`${school.name}-${i}`}
            type="button"
            onClick={() => setIndex(i)}
            className={i === index ? "h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg" : "h-10 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm"}
          >
            {school.icon} {school.name}
          </button>
        ))}
        <button
          type="button"
          className="h-10 rounded-[var(--radius-sm)] border border-border px-3 text-sm"
          onClick={() =>
            save.mutate({
              index: schools.length,
              school: {
                name: "新術系",
                icon: "✦",
                hint: "",
                positive: "",
                negative: "",
                cantrips: [],
                spells: [emptySkill()],
              },
            })
          }
        >
          加術系
        </button>
      </div>
      {current ? <SchoolEditor key={`${current.name}-${index}`} school={current} onSave={(school) => save.mutate({ index, school })} /> : null}
    </FoldSection>
  );
}
