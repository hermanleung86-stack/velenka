import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { getRulesFn, setStressDeskFn } from "@/lib/sheet/rules";
import { defaultStressTune, CALM_BREAK_GUIDE, COMBAT_BREAK_GUIDE, type StressTune } from "@/lib/sheet/stress-break";

const KEYS = ["blur", "patience", "shake", "mind", "weak", "flee", "burst"] as const;

export function StressDesk() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: ["game-rules"], queryFn: () => getRulesFn() });
  const [tune, setTune] = useState<StressTune>(defaultStressTune);

  useEffect(() => {
    if (!rules.data?.stressTune) return;
    setTune(rules.data.stressTune);
  }, [rules.data]);

  const save = useMutation({
    mutationFn: () => setStressDeskFn({ data: { stressTune: tune } }),
    onSuccess: (next) => {
      queryClient.setQueryData(["game-rules"], next);
      toast.success("壓力減益已保存");
    },
    onError: () => toast.error("沒有保存"),
  });

  return (
    <FoldSection title="壓力爆發" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        爆表時先選戰鬥中或戰鬥外。下面是兩套表裡每一條已經定好的結果，方便對照。角色卡上仍會套用這些減益。
      </p>
      <FoldSection title="戰鬥中" compact defaultOpen={false}>
        <BreakList rows={COMBAT_BREAK_GUIDE} />
      </FoldSection>
      <FoldSection title="戰鬥外" compact defaultOpen={false}>
        <BreakList rows={CALM_BREAK_GUIDE} />
      </FoldSection>
      <FoldSection title="可改的狀態數字" compact defaultOpen={false}>
      <p className="text-sm leading-relaxed text-muted">
        只改會疊在角色身上的那幾種。0 代表不減點，只改變處境。失血、掉裝備、發脾氣、罵人、回氣不在這裡改。
      </p>
      <div className="space-y-3">
        {KEYS.map((key) => {
          const row = tune[key];
          return (
            <div key={key} className="rounded-[var(--radius-sm)] border border-border p-3">
              <div className="grid gap-2 min-[720px]:grid-cols-[8rem_1fr_5rem]">
                <label className="text-[11px] text-muted">
                  名稱
                  <input
                    value={row.title}
                    maxLength={16}
                    onChange={(event) => setTune({ ...tune, [key]: { ...row, title: event.target.value } })}
                    className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                  />
                </label>
                <label className="text-[11px] text-muted">
                  效果
                  <input
                    value={row.detail}
                    maxLength={80}
                    onChange={(event) => setTune({ ...tune, [key]: { ...row, detail: event.target.value } })}
                    className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm"
                  />
                </label>
                <label className="text-[11px] text-muted">
                  檢定
                  <input
                    type="number"
                    min={-8}
                    max={0}
                    value={row.penalty}
                    onChange={(event) =>
                      setTune({ ...tune, [key]: { ...row, penalty: Math.round(Number(event.target.value) || 0) } })
                    }
                    className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm tabular-nums"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
      </FoldSection>
      <button
        type="button"
        disabled={save.isPending}
        onClick={() => save.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
      >
        保存
      </button>
    </FoldSection>
  );
}

function BreakList({
  rows,
}: {
  rows: { kind: string; title: string; detail: string }[];
}) {
  return (
    <ol className="space-y-2">
        {rows.map((row, index) => (
          <li key={row.kind} className="text-sm leading-snug">
            <span className="text-muted">{index + 1}. </span>
            <span className="font-medium">{row.title}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted">{row.detail}</span>
          </li>
        ))}
      </ol>
  );
}
