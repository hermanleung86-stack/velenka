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
    "Google 打不開這個網頁應用程式。請再按「新增部署」，不要改舊的。部署完成後用新網址。",
  LOGIN:
    "現在這個部署需要登入 Google，所以測試一定失敗。請再「新增部署」，存取對象選最下面的「任何人」，不要選「任何 Google 帳戶」。然後把新網址貼回來。",
  WRITE_FAILED:
    "連到腳本了，但寫入被拒。請確認腳本是設定裡這份、已授權，且部署為網頁應用程式。",
  BAD_RESPONSE:
    "網址有回應，但不是 Velenka 同步腳本。請把設定裡的腳本全部貼進 Apps Script 後新增部署。",
  NETWORK:
    "瀏覽器連不到腳本。請再按「新增部署」，存取對象選最下面的「任何人」，然後貼上新的 /exec 網址。",
  MISSING: "還沒有網址。請把部署後出現的 /exec 網址貼進來。",
  BAD_URL:
    "這不是網頁應用程式網址。要像 https://script.google.com/macros/s/……/exec 這樣，以 /exec 結尾。",
  NOT_FOUND:
    "腳本可能已打開，但還沒寫進 Sheet。請確認是從這份角色表開 Apps Script，存取對象是「任何人」，再用新網址測試。",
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
      if (next.saved === 0) toast.error("沒抓到頭像。請把設定裡的腳本全部取代後新增部署，再試一次");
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
            ? "寫回失敗：存取對象要選「任何人」，然後新增部署"
            : "寫回資料失敗，請先測試寫入",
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
      else if (result.wrote === 0) toast.error("寫回頭像失敗，請把腳本全部取代後新增部署");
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
          detail: "這個頁面讀不到 Google 的回覆，不代表你沒有網絡。網址可以先儲存。",
        };
      }
    },
    onSuccess: (result) => {
      if (result.ok && result.wrote) {
        setStatus("ok");
        setHint("已連上，並成功寫回 Sheet。");
        toast.success("已連上 Google Sheet，寫入正常。");
        return;
      }
      if (result.ok) {
        setStatus("ok");
        setHint("腳本打得開。改生命或儲存時會再寫一次。");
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
      setHint("測試沒有完成。如果你有網絡，這是頁面讀不到 Google 回覆，不是你斷線。網址仍可先儲存。");
      toast.error("測試沒有完成，不是你的網絡斷了");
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
        <p className="mt-1 mb-3 text-sm text-muted">
          每款紙色不只改底色，窗外天氣、街燈與窗光也會一起換。點預覽即可切換，上次選的會記住。
        </p>
        <ThemePicker />

        <h3 className="kicker mt-6">中繼站</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          生命、壓力、能量、裝備先寫進中繼站。每天早上 8:00（香港時間）自動寫回 Google Sheet，也可以隨時按「寫回資料」。
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={refreshHub.isPending}
            onClick={() => refreshHub.mutate()}
          >
            <Download className="size-4" />
            {refreshHub.isPending ? "灌入中…" : "灌入資料"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={refreshPortraits.isPending}
            onClick={() => refreshPortraits.mutate()}
          >
            <Image className="size-4" />
            {refreshPortraits.isPending ? "存頭像中…" : "灌入頭像"}
          </Button>
          <Button
            type="button"
            className="w-full"
            disabled={pushHub.isPending || (hub.data?.count ?? 0) === 0}
            onClick={() => pushHub.mutate()}
          >
            <Upload className="size-4" />
            {pushHub.isPending ? "寫回中…" : "寫回資料"}
          </Button>
          <Button
            type="button"
            className="w-full"
            disabled={pushPortraits.isPending || (hub.data?.count ?? 0) === 0}
            onClick={() => pushPortraits.mutate()}
          >
            <Image className="size-4" />
            {pushPortraits.isPending ? "寫回中…" : "寫回頭像"}
          </Button>
        </div>
        {syncLabel ? (
          <div className="mt-3">
            <JobBar label={syncLabel} value={syncProgress} />
          </div>
        ) : null}
        <Link
          to="/hub"
          onClick={onClose}
          className="mt-3 flex h-11 items-center justify-center rounded-[var(--radius-md)] border border-border text-sm text-fg"
        >
          開啟中繼站
        </Link>

        <h3 className="kicker mt-6">雙向同步</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          腳本只要在 Google 部署一次。接通成功後，網址會寫進 Sheet，所有手機、電腦自動共用，不用再貼。
        </p>
        <a
          href={SPREADSHEET_URL}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-block text-sm text-accent underline-offset-4 hover:underline"
        >
          開啟 Google Sheet
        </a>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>Sheet 選單：擴充功能 → Apps Script</li>
          <li>程式碼全選刪掉，貼設定裡複製的腳本，儲存</li>
          <li>右上「部署」→「新增部署」（不要管理舊部署）</li>
          <li>類型選「網頁應用程式」</li>
          <li>執行身分：我</li>
          <li>
            誰可以存取：選最下面的「任何人」。
            不要選「任何 Google 帳戶」，那個會害測試失敗。
          </li>
          <li>部署 → 授權 → 進階 → 前往（不安全）→ 允許</li>
          <li>複製新網址（要以 /exec 結尾），貼下面，按測試寫入</li>
        </ol>
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs text-subtle">Apps Script</p>
            <button
              type="button"
              className="flex items-center gap-1 text-xs text-muted"
              onClick={async () => {
                await navigator.clipboard.writeText(data?.script ?? "");
                toast.success("已複製腳本");
              }}
            >
              <Copy className="size-3.5" /> 複製
            </button>
          </div>
          <pre className="max-h-40 overflow-auto rounded-[var(--radius-md)] bg-bg p-3 text-[11px] leading-relaxed text-muted">
            {data?.script}
          </pre>
        </div>
        <label className="mt-4 block text-xs text-subtle" htmlFor="webhook">
          網頁應用程式網址
        </label>
        <input
          id="webhook"
          value={webhook}
          onChange={(e) => {
            setWebhook(e.target.value);
            setStatus("idle");
          }}
          placeholder="https://script.google.com/macros/s/…/exec"
          className="mt-1.5 h-11 w-full rounded-[var(--radius-md)] border border-border bg-bg px-3 text-sm outline-none ring-accent focus:ring-1"
        />
        {hint ? (
          <p
            className={
              status === "ok"
                ? "mt-2 text-sm leading-relaxed text-energy"
                : "mt-2 text-sm leading-relaxed text-hp"
            }
          >
            {hint}
          </p>
        ) : null}
        {status === "fail" && manualHref ? (
          <a
            href={manualHref}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex h-11 items-center justify-center rounded-[var(--radius-md)] border border-border text-sm text-fg"
          >
            用新分頁測試
          </a>
        ) : null}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={test.isPending}
            onClick={() => test.mutate(webhook)}
          >
            {test.isPending ? "等候 Google…" : "測試寫入"}
          </Button>
          <Button
            className="w-full"
            disabled={test.isPending}
            onClick={() => {
              const clean = extractWebhookUrl(webhook);
              if (!isLiveWebhook(clean)) {
                setStatus("fail");
                setHint(WEBHOOK_HINT.BAD_URL);
                toast.error(WEBHOOK_HINT.BAD_URL);
                return;
              }
              writeWebhook(clean);
              setSharedWebhook(clean);
              setWebhook(clean);
              void saveWebhookFn({ data: { webhook: clean } }).catch(() => undefined);
              setStatus("idle");
              setHint("網址已儲存，正在測試…");
              toast.success("網址已儲存");
              test.mutate(clean, {
                onSuccess: (result) => {
                  if (result.ok) onClose();
                },
              });
            }}
          >
            <Check className="size-4" /> 儲存
          </Button>
        </div>
      </div>
    </div>
  );
}
