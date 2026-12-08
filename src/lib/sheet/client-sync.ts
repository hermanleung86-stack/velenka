import { APPS_SCRIPT_WEBHOOK, PING_CELL, PING_PREFIX, PING_SHEET, HOOK_CELL, HOOK_PREFIX, SPREADSHEET_ID, isLiveWebhook } from "./types.ts";
import type { SheetUpdate } from "./write.ts";

export type SyncResult = { ok: boolean; error?: string };

function scriptUnreachable(status: number, text: string): boolean {
  if (status === 404 || status === 401 || status === 403) return true;
  return (
    text.includes("unable to open the file") ||
    text.includes("Page Not Found") ||
    text.includes("Sorry, unable to open")
  );
}

function wrotePayload(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const json = data as {
    ok?: boolean;
    write?: boolean;
    applied?: number;
    ping?: boolean;
    error?: string;
    service?: string;
  };
  if (json.error) return false;
  if (json.service === "velenka-sync" && json.write !== true) return false;
  if (json.write === true) return true;
  if (json.ping === true) return true;
  if (typeof json.applied === "number") return true;
  return false;
}

function scriptWrote(text: string): boolean {
  try {
    return wrotePayload(JSON.parse(text));
  } catch {
    return false;
  }
}

function payloadOf(
  sheet: string,
  updates: SheetUpdate[],
  opts?: { ping?: boolean; spreadsheetId?: string },
) {
  return {
    action: opts?.ping ? "ping" : "write",
    spreadsheetId: opts?.spreadsheetId ?? SPREADSHEET_ID,
    sheet,
    updates,
  };
}

export function extractWebhookUrl(raw: string): string {
  const match = raw.match(
    /https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/,
  );
  return (match?.[0] ?? raw).trim();
}

export function scriptHref(
  webhook: string,
  payload: unknown,
  callback?: string,
): string {
  const target = new URL(webhook);
  target.searchParams.set("payload", JSON.stringify(payload));
  if (callback) target.searchParams.set("callback", callback);
  return target.toString();
}

export async function writeProbeFromBrowser(
  webhook: string,
): Promise<SyncResult & { detail?: string }> {
  const url = extractWebhookUrl(webhook);
  if (!url) return { ok: false, error: "MISSING" };
  if (!isLiveWebhook(url)) return { ok: false, error: "BAD_URL" };
  const token = `${PING_PREFIX}${Date.now().toString(36)}`;
  const payload = {
    action: "write",
    spreadsheetId: SPREADSHEET_ID,
    sheet: PING_SHEET,
    updates: [
      { cell: PING_CELL, value: token },
      { cell: HOOK_CELL, value: `${HOOK_PREFIX}${url}` },
    ],
  };
  const json = await reachScript(url, payload, { tries: 1, timeoutMs: 20000, postMs: 12000 });
  if (!json) {
    return {
      ok: false,
      error: "NETWORK",
      detail:
        "瀏覽器連不到腳本。請用新的 /exec 網址，部署時存取對象選「任何人」，不要選「任何 Google 帳戶」。",
    };
  }
  if (wrotePayload(json)) return { ok: true };
  const err = (json as { error?: string }).error;
  return {
    ok: false,
    error: "WRITE_FAILED",
    detail: err || `腳本回了：${JSON.stringify(json).slice(0, 140)}`,
  };
}

export async function probeFromBrowser(webhook: string): Promise<SyncResult> {
  const url = (webhook || APPS_SCRIPT_WEBHOOK).trim();
  if (!url) return { ok: false, error: "MISSING" };
  try {
    const jsonp = await jsonpCall(url, { action: "ping" });
    if (wrotePayload(jsonp)) return { ok: true };
  } catch {
    /* fall through */
  }
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      credentials: "include",
      headers: { accept: "application/json,text/plain,*/*" },
    });
    const text = await res.text();
    if (scriptUnreachable(res.status, text)) return { ok: false, error: "UNREACHABLE" };
    if (
      text.startsWith("<") &&
      (text.includes("ServiceLogin") || text.includes("accounts.google.com"))
    ) {
      return { ok: false, error: "LOGIN" };
    }
    try {
      const json = JSON.parse(text) as { ok?: boolean };
      if (json.ok === true) return { ok: true };
    } catch {
      /* not json */
    }
    return { ok: false, error: "BAD_RESPONSE" };
  } catch {
    return { ok: false, error: "NETWORK" };
  }
}

export async function pushFromBrowser(
  webhook: string,
  sheet: string,
  updates: SheetUpdate[],
  opts?: { ping?: boolean; spreadsheetId?: string },
): Promise<SyncResult> {
  const url = (webhook || APPS_SCRIPT_WEBHOOK).trim();
  if (!url) return { ok: false, error: "MISSING" };
  if (updates.length === 0 && !opts?.ping) return { ok: true };
  if (opts?.ping || updates.length === 0) {
    return postScript(url, payloadOf(sheet, updates, opts));
  }
  const chunks = chunkUpdates(sheet, updates, opts);
  let last: SyncResult = { ok: true };
  for (const payload of chunks) {
    last = await postScript(url, payload);
    if (!last.ok) return last;
  }
  return last;
}

function chunkUpdates(
  sheet: string,
  updates: SheetUpdate[],
  opts?: { ping?: boolean; spreadsheetId?: string },
) {
  const limit = 850;
  const chunks: unknown[] = [];
  let current: SheetUpdate[] = [];
  for (const update of updates) {
    const trial = [...current, update];
    const size = JSON.stringify(payloadOf(sheet, trial, opts)).length;
    if (size > limit && current.length > 0) {
      chunks.push(payloadOf(sheet, current, opts));
      current = [update];
    } else {
      current = trial;
    }
  }
  if (current.length) chunks.push(payloadOf(sheet, current, opts));
  return chunks;
}

export async function spawnSheetFromBrowser(
  webhook: string,
  input: {
    name: string;
    updates: SheetUpdate[];
    attributes: string[];
    attributeScores?: Partial<Record<string, number>>;
    bestSkills?: string[];
    worstSkill?: string;
  },
): Promise<SyncResult & { detail?: string; sheet?: string }> {
  const url = webhook.trim();
  if (!url) return { ok: false, error: "MISSING", detail: "請先到設定貼上 Apps Script 網址" };
  if (!isLiveWebhook(url)) return { ok: false, error: "BAD_URL", detail: "網址不是有效的網頁應用程式" };
  const payload = {
    action: "spawn",
    spreadsheetId: SPREADSHEET_ID,
    template: "template-01",
    name: input.name,
    attributes: input.attributes,
    attributeScores: input.attributeScores ?? null,
    bestSkills: input.bestSkills ?? [],
    worstSkill: input.worstSkill ?? "",
  };
  let json: {
    ok?: boolean;
    write?: boolean;
    error?: string;
    service?: string;
    sheet?: string;
  } | null = null;
  try {
    json = (await jsonpCall(url, payload, 20000)) as {
      ok?: boolean;
      write?: boolean;
      error?: string;
      service?: string;
      sheet?: string;
    } | null;
  } catch {
    fireForm(url, payload);
    return {
      ok: false,
      error: "SENT",
      sheet: input.name,
      detail: "已送出生成。這個頁面讀不到 Google 回覆，正在等新分頁出現。",
    };
  }
  if (!json) {
    fireForm(url, payload);
    return {
      ok: false,
      error: "SENT",
      sheet: input.name,
      detail: "已送出生成。這個頁面讀不到 Google 回覆，正在等新分頁出現。",
    };
  }
  if (json.service === "velenka-sync" && json.write !== true) {
    return {
      ok: false,
      error: "OLD_SCRIPT",
      detail: "腳本還沒有生成角色的功能。請到設定把腳本全部取代，再新增部署。",
    };
  }
  if (!wrotePayload(json)) {
    return {
      ok: false,
      error: "WRITE_FAILED",
      detail: json.error || "沒有生成分頁",
    };
  }
  const sheet = json.sheet || input.name;
  if (input.updates.length > 0) {
    const written = await pushFromBrowser(url, sheet, input.updates);
    if (!written.ok) {
      return {
        ok: false,
        error: written.error,
        sheet,
        detail: `分頁 ${sheet} 已建立，但資料沒寫完。`,
      };
    }
  }
  return { ok: true, sheet };
}

export async function pushImageFromBrowser(
  webhook: string,
  sheet: string,
  dataUrl: string,
  opts?: { spreadsheetId?: string; box?: string },
): Promise<SyncResult> {
  const url = (webhook || APPS_SCRIPT_WEBHOOK).trim();
  if (!url) return { ok: false, error: "MISSING" };
  const match = dataUrl
    .trim()
    .match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return { ok: false, error: "BAD_IMAGE" };
  const payload = {
    action: "image",
    spreadsheetId: opts?.spreadsheetId ?? SPREADSHEET_ID,
    sheet,
    mime: match[1],
    data: match[2].replace(/\s+/g, ""),
    box: opts?.box || "",
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    if (scriptUnreachable(res.status, text)) return { ok: false, error: "UNREACHABLE" };
    if (
      text.startsWith("<") &&
      (text.includes("ServiceLogin") || text.includes("accounts.google.com"))
    ) {
      return { ok: false, error: "LOGIN" };
    }
    if (scriptWrote(text)) return { ok: true };
    try {
      const json = JSON.parse(text) as { ok?: boolean; error?: string };
      if (json.ok === true) return { ok: true };
    } catch {
      /* not json */
    }
  } catch {
    /* CORS or timeout */
  }
  return { ok: false, error: "WRITE_FAILED" };
}

async function reachScript(
  url: string,
  payload: unknown,
  opts?: { tries?: number; timeoutMs?: number; postMs?: number },
) {
  const tries = opts?.tries ?? 2;
  const timeoutMs = opts?.timeoutMs ?? 30000;
  for (let i = 0; i < tries; i += 1) {
    try {
      return await jsonpCall(url, payload, timeoutMs);
    } catch {
      /* script tag blocked or Google slow */
    }
  }
  return postScriptJson(url, payload, opts?.postMs ?? 45000);
}

async function postScriptJson(url: string, payload: unknown, timeoutMs = 45000) {
  try {
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    return JSON.parse(text) as {
      ok?: boolean;
      write?: boolean;
      error?: string;
      service?: string;
      sheet?: string;
    };
  } catch {
    return null;
  }
}

async function postScript(url: string, payload: unknown): Promise<SyncResult> {
  try {
    const jsonp = await jsonpCall(url, payload, 30000);
    if (wrotePayload(jsonp)) return { ok: true };
    const err = (jsonp as { error?: string } | null)?.error;
    if (err) return { ok: false, error: "WRITE_FAILED" };
  } catch {
    /* JSONP blocked or timed out */
  }

  const raw = JSON.stringify(payload);
  try {
    const res = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: raw,
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    if (
      text.includes("ServiceLogin") ||
      text.includes("accounts.google.com") ||
      text.includes("signin/identifier")
    ) {
      return { ok: false, error: "LOGIN" };
    }
    if (scriptUnreachable(res.status, text)) return { ok: false, error: "UNREACHABLE" };
    if (scriptWrote(text)) return { ok: true };
  } catch {
    /* CORS hides the body */
  }

  if (raw.length < 1800) {
    fireForm(url, payload);
    return { ok: true };
  }
  return { ok: false, error: "WRITE_FAILED" };
}

function fireBeacon(url: string, payload: unknown) {
  try {
    if (JSON.stringify(payload).length >= 1800) return;
    const img = new Image();
    img.src = scriptHref(url, payload);
  } catch {
    /* ignore */
  }
}

function jsonpCall(url: string, payload: unknown, timeoutMs = 12000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const cb = `velenkaCb_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement("script");
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, timeoutMs);
    const cleanup = () => {
      window.clearTimeout(timer);
      script.remove();
      try {
        delete (window as unknown as Record<string, unknown>)[cb];
      } catch {
        (window as unknown as Record<string, unknown>)[cb] = undefined;
      }
    };
    (window as unknown as Record<string, unknown>)[cb] = (data: unknown) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("script"));
    };
    script.src = scriptHref(url, payload, cb);
    document.head.appendChild(script);
  });
}

function fireForm(url: string, payload: unknown) {
  try {
    if (JSON.stringify(payload).length >= 1800) return;
    const iframe = document.createElement("iframe");
    iframe.name = `velenka_form_${Date.now()}`;
    iframe.style.display = "none";
    document.body.appendChild(iframe);
    const form = document.createElement("form");
    form.method = "GET";
    form.action = url;
    form.target = iframe.name;
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "payload";
    input.value = JSON.stringify(payload);
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
    window.setTimeout(() => {
      form.remove();
      iframe.remove();
    }, 4000);
  } catch {
    /* ignore */
  }
}
