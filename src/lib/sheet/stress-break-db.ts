import { getSql } from "../db.ts";

export type StressSnapMode = "snap" | "scold";

export type StressSnapCue = {
  token: number;
  at: number;
  fromId: string;
  fromName: string;
  targets: string[];
  resolved: Record<string, "pass" | "fail">;
  mode: StressSnapMode;
};

function parseTargets(raw: unknown): string[] {
  const text = typeof raw === "string" ? raw : "";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,，\s]+/)) {
    const id = part.trim();
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    out.push(id);
    if (out.length >= 24) break;
  }
  return out;
}

function parseResolved(raw: unknown): Record<string, "pass" | "fail"> {
  try {
    const value = JSON.parse(typeof raw === "string" ? raw : "{}") as Record<string, string>;
    const out: Record<string, "pass" | "fail"> = {};
    for (const [key, result] of Object.entries(value)) {
      if (result === "pass" || result === "fail") out[key.trim().toLowerCase()] = result;
    }
    return out;
  } catch {
    return {};
  }
}

async function ensureSnapTable() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists stress_snap (
      id text primary key,
      token bigint not null default 0,
      fired_at bigint not null default 0,
      from_id text not null default '',
      from_name text not null default '',
      targets text not null default '',
      resolved text not null default '{}',
      mode text not null default 'snap'
    )`,
  );
  await sql.query(`alter table stress_snap add column if not exists mode text not null default 'snap'`);
}

export async function peekStressSnap(): Promise<StressSnapCue> {
  try {
    await ensureSnapTable();
    const sql = await getSql();
    const rows = await sql.query<{
      token: number;
      fired_at: number;
      from_id: string;
      from_name: string;
      targets: string;
      resolved: string;
      mode: string;
    }>(
      `select token, fired_at, from_id, from_name, targets, resolved, mode from stress_snap where id = 'live' limit 1`,
    );
    const row = rows[0];
    if (!row) {
      return { token: 0, at: 0, fromId: "", fromName: "", targets: [], resolved: {}, mode: "snap" };
    }
    return {
      token: Number(row.token) || 0,
      at: Number(row.fired_at) || 0,
      fromId: row.from_id || "",
      fromName: row.from_name || "",
      targets: parseTargets(row.targets),
      resolved: parseResolved(row.resolved),
      mode: row.mode === "scold" ? "scold" : "snap",
    };
  } catch {
    return { token: 0, at: 0, fromId: "", fromName: "", targets: [], resolved: {}, mode: "snap" };
  }
}

export async function fireStressSnap(input: {
  fromId: string;
  fromName: string;
  targets: string[];
  mode?: StressSnapMode;
}): Promise<StressSnapCue> {
  await ensureSnapTable();
  const sql = await getSql();
  const current = await peekStressSnap();
  const token = current.token + 1;
  const targets = parseTargets(input.targets.join(","));
  const mode = input.mode === "scold" ? "scold" : "snap";
  await sql.query(
    `insert into stress_snap (id, token, fired_at, from_id, from_name, targets, resolved, mode)
     values ('live', $1, $2, $3, $4, $5, '{}', $6)
     on conflict (id) do update set
       token = excluded.token,
       fired_at = excluded.fired_at,
       from_id = excluded.from_id,
       from_name = excluded.from_name,
       targets = excluded.targets,
       resolved = excluded.resolved,
       mode = excluded.mode`,
    [token, Date.now(), input.fromId.trim(), input.fromName.trim(), targets.join(","), mode],
  );
  return peekStressSnap();
}

export async function resolveStressSnap(
  tabId: string,
  result: "pass" | "fail",
): Promise<StressSnapCue> {
  await ensureSnapTable();
  const cue = await peekStressSnap();
  const key = tabId.trim().toLowerCase();
  if (!key) return cue;
  const resolved = { ...cue.resolved, [key]: result };
  const sql = await getSql();
  await sql.query(`update stress_snap set resolved = $1 where id = 'live'`, [
    JSON.stringify(resolved),
  ]);
  return peekStressSnap();
}
