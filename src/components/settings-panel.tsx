import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, Image, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { JobBar, useJobProgress } from "@/components/job-bar";
import { ThemePicker } from "@/components/theme-picker";
import { getSyncSettings, saveWebhookFn, getHubFn, refreshHubFromSheetFn, refreshHubPortraitsFn } from "@/lib/sheet/server";
import {
  readWebhook,
  writeWebhook,
  writeWebhookOk,
  setSharedWebhook,
  clearImportedLocalState,
} from "@/lib/sheet/overlay";
import {
  APPS_SCRIPT_WEBHOOK,
  SPREADSHEET_URL,
  isLiveWebhook,
} from "@/lib/sheet/types";
import { extractWebhookUrl, scriptHref, writeProbeFromBrowser } from "@/lib/sheet/client-sync";
import { writeHubDataToSheet, writeHubPortraitsToSheet } from "@/lib/sheet/hub-push";

const WEBHOOK_HINT: Record<string, string> = {
  UNREACHABLE:
    "連不到腳本。",
  LOGIN:
    "部署需要登入。",
  WRITE_FAILED:
    "寫入被拒。",
  BAD_RESPONSE:
    "不是同步腳本。",
  NETWORK:
    "連不到腳本。",
  MISSING: "還沒有網址。",
  BAD_URL:
    "網址格式不對。",
  NOT_FOUND:
    "還沒寫進 Sheet。",
};

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["sync-settings"],
    queryFn: () => getSyncSettings(),
  });
  const hub = useQuery({
    queryKey: ["hub"],
    queryFn: () => getHubFn(),
  });
  const refreshHub = useMutation({
    mutationFn: () => refreshHubFromSheetFn(),
    onSuccess: (next) => {
      clearImportedLocalState(next.imported);
      queryClient.setQueryData(["hub"], next);
      queryClient.removeQueries({ queryKey: ["character"] });
      queryClient.removeQueries({ queryKey: ["party-live"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      toast.success("已灌入角色資料，頭像未改");
    },
    onError: () => toast.error("灌入資料失敗"),
  });
  const refreshPortraits = useMutation({
    mutationFn: () => refreshHubPortraitsFn(),
    onSuccess: (next) => {
      queryClient.setQueryData(["hub"], next);
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["character"] });
      if (next.saved === 0) toast.error("沒抓到頭像");
      else toast.success(`已把 ${next.saved} 張頭像寫進角色卡`);
    },
    onError: () => toast.error("灌入頭像失敗"),
  });
  const pushHub = useMutation({
    mutationFn: () => writeHubDataToSheet(),
    onSuccess: (result) => {
      if (result.skipped) toast.success("資料已與 Sheet 一致");
      else if (result.wrote === 0) {
        toast.error(
          result.error === "LOGIN"
            ? "寫回失敗"
            : "寫回資料失敗",
        );
      }
      else toast.success(`已寫回 ${result.wrote} 份角色資料到 Sheet`);
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message === "MISSING"
        ? "還沒接通 Apps Script"
        : "寫回資料失敗");
    },
  });
  const pushPortraits = useMutation({
    mutationFn: () => writeHubPortraitsToSheet(),
    onSuccess: (result) => {
      if (result.skipped) toast.success("沒有可寫回的頭像");
      else if (result.wrote === 0) toast.error("寫回頭像失敗");
      else toast.success(`已寫回 ${result.wrote} 張頭像到 Sheet`);
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message === "MISSING"
        ? "還沒接通 Apps Script"
        : "寫回頭像失敗");
    },
  });
  const [webhook, setWebhook] = useState(APPS_SCRIPT_WEBHOOK);
  const [status, setStatus] = useState<"idle" | "ok" | "fail">("idle");
  const [hint, setHint] = useState("");
  const [manualHref, setManualHref] = useState("");

  const test = useMutation({
    mutationFn: async (url: string) => {
      const clean = extractWebhookUrl(url);
      try {
        const direct = await writeProbeFromBrowser(clean);
        if (direct.ok) {
          writeWebhook(clean);
          writeWebhookOk(true);
          setSharedWebhook(clean);
          await saveWebhookFn({ data: { webhook: clean } }).catch(() => undefined);
          return { ok: true as const, wrote: true, webhook: clean, error: undefined, detail: "" };
        }
        return {
          ok: false as const,
          wrote: false,
          webhook: clean,
          error: direct.error,
          detail: direct.detail || WEBHOOK_HINT[direct.error ?? ""] || "",
        };
      } catch {
        return {
          ok: false as const,
          wrote: false,
          webhook: clean,
          error: "NETWORK",
          detail: "讀不到 Google 的回覆。",
        };
      }
    },
    onSuccess: (result) => {
      if (result.ok && result.wrote) {
        setStatus("ok");
        setHint("已連上。");
        toast.success("已連上");
        return;
      }
      if (result.ok) {
        setStatus("ok");
        setHint("腳本打得開。");
        toast.success("腳本打得開。");
        return;
      }
      setStatus("fail");
      setHint(
        result.detail ||
          WEBHOOK_HINT[result.error ?? ""] ||
          WEBHOOK_HINT.UNREACHABLE,
      );
      if (result.webhook) {
        setManualHref(scriptHref(result.webhook, { action: "ping" }));
      }
      toast.error(
        result.detail ||
          WEBHOOK_HINT[result.error ?? ""] ||
          "還不能寫回 Sheet",
      );
    },
    onError: () => {
      setStatus("fail");
      setHint("測試沒有完成。");
      toast.error("測試沒有完成");
    },
  });

  useEffect(() => {
    const url = data?.webhook || readWebhook() || APPS_SCRIPT_WEBHOOK;
    setWebhook(url);
  }, [data]);

  const syncLabel = refreshHub.isPending
    ? "灌入資料"
    : refreshPortraits.isPending
      ? "灌入頭像"
      : pushHub.isPending
        ? "寫回資料"
        : pushPortraits.isPending
          ? "寫回頭像"
          : test.isPending
            ? "測試寫入"
            : "";
  const syncProgress = useJobProgress(Boolean(syncLabel));

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-bg/70 p-0 sm:items-center sm:p-6">
      <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[var(--radius-2xl)] bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:rounded-[var(--radius-2xl)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl">檔案室</h2>
          <button
            type="button"
            aria-label="關閉"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] hover:bg-elevated"
          >
            <X className="size-5" />
          </button>
        </div>

        <h3 className="kicker">紙色</h3>
        <ThemePicker />

      </div>
    </div>
  );
}
