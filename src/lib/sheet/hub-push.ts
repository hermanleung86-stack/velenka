import { prepareHubSheetPushFn, pushHubDataFn, pushHubPortraitsFn } from "./server.ts";
import { pushFromBrowser } from "./client-sync.ts";
import { readWebhook } from "./overlay.ts";

export type HubPushResult = {
  wrote: number;
  skipped: boolean;
  total: number;
  error?: string;
};

export async function writeHubDataToSheet(): Promise<HubPushResult> {
  const server = await pushHubDataFn({ data: { webhook: readWebhook() } });
  if (server.skipped || server.wrote > 0) return server;
  if (server.error && server.error !== "LOGIN" && server.error !== "WRITE_FAILED") {
    return server;
  }
  const prep = await prepareHubSheetPushFn();
  const webhook = readWebhook() || prep.webhook;
  if (prep.jobs.length === 0) return { wrote: 0, skipped: true, total: 0 };
  if (!webhook) throw new Error("MISSING");
  let wrote = 0;
  let error: string | undefined;
  for (const job of prep.jobs) {
    const result = await pushFromBrowser(webhook, job.sheet, job.updates);
    if (result.ok) wrote += 1;
    else error = result.error ?? "WRITE_FAILED";
  }
  return {
    wrote,
    skipped: false,
    total: prep.jobs.length,
    error: wrote === 0 ? error ?? server.error : undefined,
  };
}

export async function writeHubPortraitsToSheet(): Promise<HubPushResult> {
  return pushHubPortraitsFn({ data: { webhook: readWebhook() } });
}
