import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { Button } from "@/components/ui/button";
import { JobBar, useJobProgress } from "@/components/job-bar";
import { compressPortrait } from "@/components/portrait-upload";
import { pushFromBrowser, pushImageFromBrowser, spawnSheetFromBrowser } from "@/lib/sheet/client-sync";
import {
  applyLifeDefaults,
  attributeScore,
  draftSheetUpdates,
  parseCharacterDraft,
  rankedAttributes,
  type CharacterDraft,
} from "@/lib/sheet/character-draft";
import { readWebhook } from "@/lib/sheet/overlay";
import {
  readTemplateIdentityFn,
  refreshHubFromSheetFn,
  sheetExistsFn,
  uploadCharacterPortraitFn,
} from "@/lib/sheet/server";

const AFFILIATIONS = ["術士學院", "黑貓偵探社", "執法隊", "邊防軍"] as const;
const ATTR_CHOICES = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;

const OCCUPATION_FOR: Record<(typeof AFFILIATIONS)[number], string> = {
  術士學院: "學生",
  黑貓偵探社: "靈探",
  執法隊: "特殊部隊",
  邊防軍: "小隊長",
};

function occupationFor(affiliation: string) {
  return OCCUPATION_FOR[affiliation as (typeof AFFILIATIONS)[number]] ?? "";
}

const SAMPLE = `1. 階層: 山民
2. 身高: 180cm
3. 體型: 高大肥
4. 性格: 傲慢，厭蠢（愛吐槽）
5. 邪惡
6. 灰色
7. 逃離大山，完成成人禮
8. 名字: 亞歷斯
9. 性別: 男
屬性 1.體術 2.感知
最強技能 1.近戰格鬥 2.危機感知
最弱. 閱讀氣氛
id。alex`;

async function waitForSheet(name: string) {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, 3000));
    try {
      const found = await sheetExistsFn({ data: { name } });
      if (found.ok) return true;
    } catch {
      /* keep waiting */
    }
  }
  return false;
}

export function CharacterDraftDesk() {
  const queryClient = useQueryClient();
  const [raw, setRaw] = useState("");
  const [draft, setDraft] = useState<CharacterDraft | null>(null);
  const [portrait, setPortrait] = useState("");
  const [busy, setBusy] = useState(false);
  const createProgress = useJobProgress(busy);

  async function parse() {
    const next = parseCharacterDraft(raw);
    if (!next.occupation || !next.affiliation) {
      try {
        const tmpl = await readTemplateIdentityFn();
        if (!next.occupation) next.occupation = tmpl.occupation;
        if (!next.affiliation) next.affiliation = tmpl.affiliation;
      } catch {
        /* preview can still be confirmed */
      }
    }
    const job = occupationFor(next.affiliation);
    if (job) next.occupation = job;
    if (!next.sheetName || !next.name) {
      toast.error("要有名字和 id");
      return;
    }
    setDraft(applyLifeDefaults(next));
  }

  function patch(part: Partial<CharacterDraft>) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...part };
      if (part.origin != null || part.occupation != null || part.affiliation != null) {
        return applyLifeDefaults(next);
      }
      return next;
    });
  }

  async function create() {
    if (!draft) return;
    setBusy(true);
    try {
      const updates = draftSheetUpdates(draft);
      const result = await spawnSheetFromBrowser(readWebhook(), {
        name: draft.sheetName.trim(),
        updates,
        attributes: draft.attributes,
        bestSkills: draft.bestSkills,
        worstSkill: draft.worstSkill,
      });
      let sheet = result.sheet || draft.sheetName.trim();
      if (!result.ok && result.error === "SENT") {
        toast("已送出，正在等新分頁…");
        const found = await waitForSheet(sheet);
        if (!found) {
          toast.error("新分頁還沒出現。請確認腳本已新增部署，存取對象是「任何人」。");
          return;
        }
        const written = await pushFromBrowser(readWebhook(), sheet, updates);
        if (!written.ok) {
          toast.error(`分頁 ${sheet} 已出現，但資料沒寫完。`);
          return;
        }
      } else if (!result.ok) {
        toast.error(result.detail || "沒有生成角色卡");
        return;
      } else {
        sheet = result.sheet || sheet;
      }
      toast.success(`已在 Sheet 建立 ${sheet}`);
      try {
        const hub = await refreshHubFromSheetFn();
        queryClient.setQueryData(["hub"], hub);
        void queryClient.invalidateQueries({ queryKey: ["roster"] });
      } catch {
        toast.error("分頁已建立。請再到角色庫按灌入資料。");
      }
      if (portrait) {
        try {
          await uploadCharacterPortraitFn({
            data: { id: sheet, dataUrl: portrait, webhook: readWebhook(), box: "I6:N16" },
          });
          toast.success("頭像已放到角色卡");
        } catch {
          const pushed = await pushImageFromBrowser(readWebhook(), sheet, portrait, { box: "I6:N16" });
          if (pushed.ok) toast.success("頭像已寫進 Sheet");
          else toast.error("角色已建立，頭像還沒放上。可再到角色卡換頭像。");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <FoldSection title="角色創作" className="mt-8">
      <p className="kicker">template-01</p>
      <p className="max-w-xl text-sm leading-relaxed text-muted">
        貼上決定。先預覽，確定後會複製 template-01，建成新分頁。三個屬性是 5、4、3，兩個是 4、3。
      </p>
      <textarea
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
        placeholder={SAMPLE}
        rows={12}
        className="mt-4 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 py-2 text-sm leading-relaxed text-fg outline-none ring-accent focus:ring-1"
      />
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="outline" onClick={() => void parse()}>
          解析預覽
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setRaw("");
            setDraft(null);
            setPortrait("");
          }}
        >
          清空
        </Button>
      </div>
      {draft ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Field label="分頁" value={draft.sheetName} onChange={(sheetName) => patch({ sheetName })} />
          <Field label="名字" value={draft.name} onChange={(name) => patch({ name })} />
          <Field label="性別" value={draft.gender} onChange={(gender) => patch({ gender })} />
          <Field label="年齡" value={draft.age} onChange={(age) => patch({ age })} />
          <Field label="身高" value={draft.height} onChange={(height) => patch({ height })} />
          <Field label="體型" value={draft.physique} onChange={(physique) => patch({ physique })} />
          <Field label="階層" value={draft.origin} onChange={(origin) => patch({ origin })} />
          <Field label="立場" value={draft.alignment} onChange={(alignment) => patch({ alignment })} />
          <Field label="守法" value={draft.legality} onChange={(legality) => patch({ legality })} />
          <Field label="職業" value={draft.occupation} onChange={(occupation) => patch({ occupation })} />
          <label className="block text-xs text-muted">
            隸屬
            <select
              value={AFFILIATIONS.includes(draft.affiliation as (typeof AFFILIATIONS)[number]) ? draft.affiliation : ""}
              onChange={(event) => {
                const affiliation = event.target.value;
                patch({ affiliation, occupation: occupationFor(affiliation) || draft.occupation });
              }}
              className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg outline-none"
            >
              <option value="">選擇隸屬</option>
              {AFFILIATIONS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <Field label="資產" value={draft.wealth} onChange={(wealth) => patch({ wealth })} />
          <Field
            label="性格"
            value={draft.traits.join("，")}
            onChange={(value) => patch({ traits: value.split(/[，,]/).map((item) => item.trim()).filter(Boolean) })}
          />
          <Choice
            label="第一高"
            value={draft.attributes[0] ?? ""}
            options={ATTR_CHOICES}
            onChange={(value) => patch({ attributes: [value, draft.attributes[1] ?? "", draft.attributes[2] ?? ""] })}
          />
          <Choice
            label="第二高"
            value={draft.attributes[1] ?? ""}
            options={ATTR_CHOICES}
            onChange={(value) => patch({ attributes: [draft.attributes[0] ?? "", value, draft.attributes[2] ?? ""] })}
          />
          <Choice
            label="第三高"
            value={draft.attributes[2] ?? ""}
            options={ATTR_CHOICES}
            onChange={(value) => patch({ attributes: [draft.attributes[0] ?? "", draft.attributes[1] ?? "", value] })}
          />
          <Field
            label="強項1"
            hint="寫進 Sheet 的強項1"
            value={draft.bestSkills[0] ?? ""}
            onChange={(value) => patch({ bestSkills: [value.trim(), draft.bestSkills[1] ?? ""] })}
          />
          <Field
            label="強項2"
            hint="寫進 Sheet 的強項2"
            value={draft.bestSkills[1] ?? ""}
            onChange={(value) => patch({ bestSkills: [draft.bestSkills[0] ?? "", value.trim()] })}
          />
          <Field
            label="弱點1"
            hint="寫進 Sheet 的弱點"
            value={draft.worstSkill}
            onChange={(worstSkill) => patch({ worstSkill })}
          />
          <div className="sm:col-span-2">
            <p className="text-xs text-muted">頭像</p>
            <div className="mt-1 flex items-center gap-3">
              {portrait ? (
                <img src={portrait} alt="" className="size-16 rounded-[var(--radius-sm)] object-cover" />
              ) : (
                <div className="flex size-16 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-border text-[10px] text-subtle">
                  未選
                </div>
              )}
              <label className="cursor-pointer text-sm text-accent">
                上傳生成頭像
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    void compressPortrait(file)
                      .then(setPortrait)
                      .catch(() => toast.error("讀取圖片失敗"));
                  }}
                />
              </label>
            </div>
          </div>
          <label className="sm:col-span-2 block text-xs text-muted">
            背景
            <textarea
              value={draft.bio}
              onChange={(event) => patch({ bio: event.target.value })}
              rows={3}
              className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm text-fg outline-none"
            />
          </label>
          <p className="sm:col-span-2 text-xs leading-relaxed text-subtle">
            {rankHint(draft.attributes)}
            沒寫的屬性是 2。沒寫職業或隸屬時，會自動填上 template-01 的職業和隸屬。
          </p>
          <Button type="button" disabled={busy || !draft.sheetName || !draft.name} onClick={() => void create()}>
            {busy ? "生成中…" : `確定，建立 ${draft.sheetName}`}
          </Button>
          {busy ? <JobBar label="生成角色卡" value={createProgress} /> : null}
        </div>
      ) : null}
    </FoldSection>
  );
}

function rankHint(attributes: string[]) {
  const ranked = rankedAttributes(attributes);
  if (ranked.length === 0) return "可以選第一高、第二高、第三高。三個是 5、4、3；兩個是 4、3。";
  const text = ranked
    .map((name, index) => `${name} ${attributeScore(ranked.length, index)}`)
    .join("、");
  return `屬性：${text}。`;
}

function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const known = options.includes(value);
  return (
    <label className="block text-xs text-muted">
      {label}
      <select
        value={known ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg outline-none"
      >
        <option value="">選擇</option>
        {options.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-xs text-muted">
      {label}
      {hint ? <span className="mt-0.5 block text-[10px] text-subtle">{hint}</span> : null}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm text-fg outline-none"
      />
    </label>
  );
}
