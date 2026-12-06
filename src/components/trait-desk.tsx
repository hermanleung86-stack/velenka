import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { getCreationFlowFn, setCreationFlowFn, type CreationFlow, type FlowChoice } from "@/lib/sheet/creation-flow";

const field = "mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 py-1.5 text-sm outline-none";

export function TraitDesk() {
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
      toast.success("特性已保存");
    },
    onError: () => toast.error("沒有保存"),
  });
  if (!draft) return <p className="mt-6 text-sm text-muted">正在讀取特性…</p>;
  const index = draft.steps.findIndex((step) => step.id === "boon");
  const step = index >= 0 ? draft.steps[index] : null;

  function patch(choices: FlowChoice[], part?: { title?: string; explain?: string }) {
    setDraft((current) => {
      if (!current) return current;
      const steps = current.steps.map((row, i) => (i === index ? { ...row, ...part, choices } : row));
      return { ...current, steps };
    });
  }

  return (
    <FoldSection title="普通人特性" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">非術士創建角色時選一項。改字、改說明、加或刪，然後保存。</p>
      {step ? (
        <div className="space-y-2">
          <label className="block text-xs text-muted">
            題目
            <input value={step.title} onChange={(event) => patch(step.choices, { title: event.target.value })} className={`${field} h-10`} />
          </label>
          <label className="block text-xs text-muted">
            說明
            <textarea value={step.explain} rows={2} onChange={(event) => patch(step.choices, { explain: event.target.value })} className={field} />
          </label>
          {step.choices.map((choice, choiceIndex) => (
            <div key={`${choice.label}-${choiceIndex}`} className="rounded-[var(--radius-sm)] border border-border p-2">
              <label className="block text-[11px] text-muted">
                名字
                <input
                  value={choice.label}
                  onChange={(event) =>
                    patch(step.choices.map((row, n) => (n === choiceIndex ? { ...row, label: event.target.value } : row)))
                  }
                  className={`${field} h-9`}
                />
              </label>
              <label className="mt-2 block text-[11px] text-muted">
                說明
                <textarea
                  value={choice.explain}
                  rows={2}
                  onChange={(event) =>
                    patch(step.choices.map((row, n) => (n === choiceIndex ? { ...row, explain: event.target.value } : row)))
                  }
                  className={field}
                />
              </label>
              <button type="button" onClick={() => patch(step.choices.filter((_, n) => n !== choiceIndex))} className="mt-2 text-xs text-muted">
                刪除
              </button>
            </div>
          ))}
          <button type="button" onClick={() => patch([...step.choices, { label: "新特性", explain: "" }])} className="h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs">
            加特性
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">創建流程裡還沒有特性這一題。</p>
      )}
      <button type="button" disabled={save.isPending || !step} onClick={() => save.mutate()} className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-40">
        保存特性
      </button>
    </FoldSection>
  );
}
