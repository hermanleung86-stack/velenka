import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import {
  getCreationFlowFn,
  setCreationFlowFn,
  type CreationFlow,
  type FlowChoice,
  type FlowStep,
} from "@/lib/sheet/creation-flow";

const field = "mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm outline-none";

export function CreationFlowDesk() {
  const queryClient = useQueryClient();
  const flow = useQuery({ queryKey: ["creation-flow"], queryFn: () => getCreationFlowFn() });
  const [draft, setDraft] = useState<CreationFlow | null>(null);
  useEffect(() => {
    if (flow.data) setDraft(flow.data);
  }, [flow.data]);

  const save = useMutation({
    mutationFn: () => setCreationFlowFn({ data: draft ?? { intro: "", portrait: true, steps: [] } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["creation-flow"], next);
      setDraft(next);
      toast.success("創建流程已保存");
    },
    onError: () => toast.error("沒有保存"),
  });

  if (!draft) return <p className="mt-6 text-sm text-muted">正在讀取創建流程…</p>;

  function patchStep(index: number, part: Partial<FlowStep>) {
    setDraft((current) => {
      if (!current) return current;
      const steps = current.steps.map((step, i) => (i === index ? { ...step, ...part } : step));
      return { ...current, steps };
    });
  }

  function patchChoice(stepIndex: number, choiceIndex: number, part: Partial<FlowChoice>) {
    setDraft((current) => {
      if (!current) return current;
      const steps = current.steps.map((step, i) => {
        if (i !== stepIndex) return step;
        const choices = step.choices.map((choice, n) => (n === choiceIndex ? { ...choice, ...part } : choice));
        return { ...step, choices };
      });
      return { ...current, steps };
    });
  }

  function move(index: number, dir: -1 | 1) {
    setDraft((current) => {
      if (!current) return current;
      const next = index + dir;
      if (next < 0 || next >= current.steps.length) return current;
      const steps = [...current.steps];
      const [row] = steps.splice(index, 1);
      if (!row) return current;
      steps.splice(next, 0, row);
      return { ...current, steps };
    });
  }

  return (
    <div className="mt-6 space-y-4">
      <div>
        <h2 className="font-serif text-2xl">創建流程</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          主頁「創建角色」按這裡的順序一題一題問。題目、說明、例子和每個選項都可以改。改完要按保存。
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.portrait !== false}
          onChange={(event) => setDraft({ ...draft, portrait: event.target.checked })}
        />
        開放頭像生成
      </label>
      <p className="-mt-2 text-xs leading-relaxed text-muted">關掉之後，玩家創建角色不會進入生成頭像。</p>
      </div>
      <label className="block text-xs text-muted">
        開頭說明
        <textarea
          value={draft.intro}
          rows={3}
          onChange={(event) => setDraft({ ...draft, intro: event.target.value })}
          className={field}
        />
      </label>
      {draft.steps.map((step, index) => (
        <FoldSection key={step.id} title={step.title || step.id} compact defaultOpen={false}>
          <div className="flex gap-2">
            <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs disabled:opacity-40">
              上移
            </button>
            <button
              type="button"
              disabled={index === draft.steps.length - 1}
              onClick={() => move(index, 1)}
              className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs disabled:opacity-40"
            >
              下移
            </button>
            <span className="self-center text-xs text-subtle">{step.kind === "choice" ? "選項" : "填字"}</span>
          </div>
          <label className="block text-xs text-muted">
            題目
            <input value={step.title} onChange={(event) => patchStep(index, { title: event.target.value })} className={`${field} h-10`} />
          </label>
          <label className="block text-xs text-muted">
            要填什麼
            <textarea value={step.explain} rows={3} onChange={(event) => patchStep(index, { explain: event.target.value })} className={field} />
          </label>
          <label className="block text-xs text-muted">
            例子
            <input value={step.example} onChange={(event) => patchStep(index, { example: event.target.value })} className={`${field} h-10`} />
          </label>
          {step.id === "boon" ? (
            <p className="text-xs leading-relaxed text-muted">非術士都能立刻選擇一項特質。可以改字、改說明、加或刪。</p>
          ) : null}
          {step.kind === "choice" ? (
            <div className="space-y-2">
              <p className="text-xs text-muted">選項。名字是玩家選到的字，下面解釋這個選項是什麼。</p>
              {step.choices.map((choice, choiceIndex) => (
                <div key={`${step.id}-${choiceIndex}`} className="rounded-[var(--radius-sm)] border border-border p-2">
                  <label className="block text-[11px] text-muted">
                    選項
                    <input
                      value={choice.label}
                      onChange={(event) => patchChoice(index, choiceIndex, { label: event.target.value })}
                      className={`${field} h-9`}
                    />
                  </label>
                  <label className="mt-2 block text-[11px] text-muted">
                    這個選項是什麼
                    <textarea
                      value={choice.explain}
                      rows={2}
                      onChange={(event) => patchChoice(index, choiceIndex, { explain: event.target.value })}
                      className={field}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={step.choices.length <= 0}
                    onClick={() =>
                      patchStep(index, { choices: step.choices.filter((_, n) => n !== choiceIndex) })
                    }
                    className="mt-2 text-xs text-muted disabled:opacity-40"
                  >
                    移除這個選項
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => patchStep(index, { choices: [...step.choices, { label: "新選項", explain: "" }] })}
                className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"
              >
                加選項
              </button>
            </div>
          ) : null}
        </FoldSection>
      ))}
      <button
        type="button"
        disabled={save.isPending}
        onClick={() => save.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
      >
        保存流程
      </button>
    </div>
  );
}
