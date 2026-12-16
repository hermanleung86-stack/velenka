import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateMissionFn } from "@/lib/sheet/missions";
import type { Mission } from "@/lib/sheet/mission-db";

export function MissionQuickEdit({ mission }: { mission: Mission }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (patch: { title?: string; detail?: string; headcount?: string; duration?: string }) =>
      updateMissionFn({
        data: {
          id: mission.id,
          title: patch.title,
          detail: patch.detail,
          card: patch.headcount != null || patch.duration != null ? { headcount: patch.headcount, duration: patch.duration } : undefined,
        },
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(["missions"], next);
    },
    onError: () => toast.error("任務沒有保存"),
  });
  const box = "h-8 min-w-0 rounded-[var(--radius-xs)] border border-border bg-bg px-1 text-sm outline-none";
  return (
    <div className="mt-2 grid grid-cols-2 gap-1">
      <input aria-label="任務名稱" defaultValue={mission.title} onBlur={(event) => save.mutate({ title: event.target.value.trim() })} className={`${box} col-span-2`} />
      <input aria-label="人數" defaultValue={mission.headcount} placeholder="人數" onBlur={(event) => save.mutate({ headcount: event.target.value.trim() })} className={box} />
      <input aria-label="時長" defaultValue={mission.duration} placeholder="時長" onBlur={(event) => save.mutate({ duration: event.target.value.trim() })} className={box} />
      <textarea aria-label="任務簡介" defaultValue={mission.detail} rows={3} onBlur={(event) => save.mutate({ detail: event.target.value.trim() })} className="col-span-2 rounded-[var(--radius-xs)] border border-border bg-bg px-1 py-1 text-sm outline-none" />
    </div>
  );
}
