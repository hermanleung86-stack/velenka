import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { deleteJobFn, listJobsFn, saveJobFn, type JobOffer } from "@/lib/sheet/jobs";

const ATTRS = ["", "體術", "知識", "社交", "精神", "靈巧"] as const;

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-sm";

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return message && message.length < 90 ? `保存失敗：${message}` : "保存失敗";
}

function JobRow({
  job,
  onSave,
  onDelete,
}: {
  job: JobOffer;
  onSave: (job: JobOffer) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState(job);
  useEffect(() => {
    setDraft(job);
  }, [job]);

  return (
    <li className="rounded-[var(--radius-sm)] border border-border p-2">
      <div className="grid grid-cols-2 gap-1.5">
        <input
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          placeholder="工作名稱"
          className={`${field} col-span-2`}
        />
        <label className="text-[11px] text-subtle">
          兩星期銀幣
          <input
            type="number"
            min={0}
            value={draft.pay}
            onChange={(event) => setDraft({ ...draft, pay: Number(event.target.value) || 0 })}
            className={`${field} mt-1`}
          />
        </label>
        <label className="text-[11px] text-subtle">
          屬性
          <select
            value={draft.attr}
            onChange={(event) => setDraft({ ...draft, attr: event.target.value })}
            className={`${field} mt-1`}
          >
            <option value="">無</option>
            {ATTRS.filter(Boolean).map((attr) => (
              <option key={attr}>{attr}</option>
            ))}
          </select>
        </label>
        <label className="text-[11px] text-subtle">
          需要
          <input
            type="number"
            min={0}
            value={draft.need}
            onChange={(event) => setDraft({ ...draft, need: Number(event.target.value) || 0 })}
            className={`${field} mt-1`}
          />
        </label>
        <label className="text-[11px] text-subtle">
          解鎖
          <input
            value={draft.unlock}
            onChange={(event) => setDraft({ ...draft, unlock: event.target.value })}
            placeholder="黑市"
            className={`${field} mt-1`}
          />
        </label>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => onSave(draft)} className="h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg">
          保存
        </button>
        <button type="button" onClick={() => onDelete(job.id)} className="h-9 px-2 text-xs text-muted">
          刪除
        </button>
      </div>
    </li>
  );
}

export function JobsDesk() {
  const queryClient = useQueryClient();
  const jobs = useQuery({ queryKey: ["upgrade-jobs"], queryFn: () => listJobsFn() });
  const [name, setName] = useState("");

  const save = useMutation({
    mutationFn: (job: JobOffer) =>
      saveJobFn({
        data: {
          id: job.id || undefined,
          name: job.name,
          pay: job.pay,
          attr: (ATTRS.includes(job.attr as (typeof ATTRS)[number]) ? job.attr : "") as (typeof ATTRS)[number],
          need: job.need,
          unlock: job.unlock,
        },
      }),
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["upgrade-jobs"] });
      toast.success("工作已保存");
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteJobFn({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["upgrade-jobs"] });
      toast.success("已刪除");
    },
  });

  return (
    <FoldSection title="工作" className="mt-6">
      <p className="text-sm leading-relaxed text-muted">
        一份工作是兩星期。收入用銀幣，100 銀幣 = 1 金幣。
      </p>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = name.trim();
          if (!next) return;
          save.mutate({ id: "", name: next, pay: 500, attr: "", need: 0, unlock: "" });
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="新工作名稱"
          className={field}
        />
        <button type="submit" className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg">
          新增
        </button>
      </form>
      <ul className="space-y-2">
        {(jobs.data ?? []).map((job) => (
          <JobRow
            key={job.id}
            job={job}
            onSave={(next) => {
              if (!next.name.trim()) return;
              save.mutate(next);
            }}
            onDelete={(id) => remove.mutate(id)}
          />
        ))}
      </ul>
    </FoldSection>
  );
}
