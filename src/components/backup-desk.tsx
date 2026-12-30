import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { backupNowFn, backupSlotsFn, backupStatusFn } from "@/lib/sheet/backup";
import { downloadCoreArchiveFn } from "@/lib/sheet/core-rebuild-server";

function when(at: number) {
  if (!at) return "";
  try {
    return new Date(at).toLocaleString("zh-HK", { hour12: false });
  } catch {
    return "";
  }
}

export function BackupDesk() {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ["site-backup"], queryFn: () => backupStatusFn() });
  const slots = useQuery({ queryKey: ["site-backup-slots"], queryFn: () => backupSlotsFn() });
  const archive = useMutation({
    mutationFn: () => downloadCoreArchiveFn({ data: { clerkPin: ADMIN_PIN } }),
    onSuccess: (result) => {
      const blob = new Blob([JSON.stringify(result.files, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "velenka-rebuild-archive.json";
      link.click();
      URL.revokeObjectURL(url);
      toast.success(result.count ? `已下載 ${result.count} 份重整前檔案` : "還沒有重整前檔案");
    },
    onError: () => toast.error("下載失敗"),
  });
  const now = useMutation({
    mutationFn: () => backupNowFn({ data: { clerkPin: ADMIN_PIN } }),
    onSuccess: (meta) => {
      queryClient.setQueryData(["site-backup"], meta);
      void queryClient.invalidateQueries({ queryKey: ["site-backup-slots"] });
      toast.success(meta ? "已複製一份" : "沒有寫入");
    },
    onError: () => toast.error("複製失敗"),
  });
  const row = status.data;

  return (
    <section className="mt-6 space-y-3">
      <h2 className="font-serif text-2xl">備用</h2>
      <p className="text-sm">
        {row ? `最近一份：${row.day} · ${when(row.at)} · ${row.people} 人` : "還沒有副本。"}
      </p>
      <button
        type="button"
        disabled={now.isPending}
        onClick={() => now.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-fg px-3 text-sm text-bg disabled:opacity-50"
      >
        {now.isPending ? "複製中…" : "現在複製一份"}
      </button>
      <button
        type="button"
        disabled={archive.isPending}
        onClick={() => archive.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-50"
      >
        {archive.isPending ? "準備中…" : "下載重整前檔案"}
      </button>
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {(slots.data ?? []).map((save, i) => (
          <div
            key={i}
            title={save ? `${save.day} · ${when(save.at)} · ${save.people} 人` : "空"}
            className={`rounded-[var(--radius-sm)] px-1.5 py-1 text-center text-[11px] leading-tight ${save ? "bg-elevated" : "opacity-40"}`}
          >
            <div className="font-semibold">{i + 1}</div>
            <div>{save ? save.day.slice(5) : "—"}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
