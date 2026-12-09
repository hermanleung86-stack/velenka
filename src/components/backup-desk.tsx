import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ADMIN_PIN } from "@/lib/admin-gate";
import { backupNowFn, backupStatusFn } from "@/lib/sheet/backup";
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
    mutationFn: () => backupNowFn(),
    onSuccess: (meta) => {
      queryClient.setQueryData(["site-backup"], meta);
      toast.success(meta ? "已複製一份" : "沒有寫入");
    },
    onError: () => toast.error("複製失敗"),
  });
  const row = status.data;

  return (
    <section className="mt-6 space-y-3">
      <h2 className="font-serif text-2xl">備用</h2>
      <p className="text-sm leading-relaxed text-muted">
        每天上午 10 點之後，第一次打開 GM 房間會自動複製一份角色、工作、商店、法術和規則。頭像原圖不會塞進副本，避免檔案太大。
      </p>
      <p className="text-sm leading-relaxed text-muted">
        這裡不能另外開一個網站。vlkbackup 那種地址開不出來，安全副本留在這個 GM 房間裡。
      </p>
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
      <p className="text-sm leading-relaxed text-muted">
        市民檔案更新前的整張舊角色會另外留底，玩家完成更新也不會蓋掉這份。給 GM 日後查沒有列在新卡上的舊資料。
      </p>
      <button
        type="button"
        disabled={archive.isPending}
        onClick={() => archive.mutate()}
        className="h-10 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-50"
      >
        {archive.isPending ? "準備中…" : "下載重整前檔案"}
      </button>
    </section>
  );
}
