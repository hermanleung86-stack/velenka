import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { saveCoreRebuild } from "./core-rebuild-persistence.ts";
import type { HubEntry } from "./hub.ts";
import type { Character } from "./types.ts";

test("only one confirmation persists and recovery changes only old identity fields", async () => {
  const db = new PGlite();
  try {
    const sql = {
      query: async <T>(query: string, params?: unknown[]) => (await db.query<T>(query, params)).rows,
    } as Sql;
    for (const migration of ["0002_play_state.sql", "0003_hub_cards.sql"]) {
      await db.exec(await readFile(new URL(`../../../migrations/${migration}`, import.meta.url), "utf8"));
    }
    await db.exec(`
      create table hub_deleted (tab_id text primary key);
      create table character_core_archive (tab_id text primary key, at bigint not null, payload text not null);
      create table session_stress_base (tab_id text primary key);
      insert into session_stress_base values ('eva-01');
      insert into play_state values ('eva-01', 2, 6, 1, 6, 3, 4, '[]', '[]', '[]', 4);
    `);
    const original = { tabId: "Eva-01", name: "舊身份", bio: "舊背景", traits: ["八卦"] } as Character;
    const previous: HubEntry = { character: original, updatedAt: 5, sheetAt: 3, source: "sheet" };
    await sql.query("insert into hub_cards values ('eva-01', $1, 5, 3, 'sheet')", [JSON.stringify(previous)]);
    const rebuilt: Character = {
      ...original,
      name: "被覆蓋的名字",
      bio: "被覆蓋的背景",
      traits: [],
      hp: { current: 3, max: 8, label: "生命" },
      energy: { current: 2, max: 7, label: "能量" },
      weapons: [{ name: "新武器", range: "0", damage: "1d4", maxDamage: "4", req: "", law: "" }],
      coreRebuild: 1,
      coreRebuildAt: 10,
    };

    const attempts = await Promise.all([
      saveCoreRebuild(sql, previous, rebuilt, 10),
      saveCoreRebuild(sql, previous, { ...rebuilt, name: "重複送出" }, 11),
    ]);
    assert.ok(attempts[0]);
    assert.equal(attempts[1], null);
    assert.deepEqual(await sql.query("select tab_id from play_state"), []);
    assert.deepEqual(await sql.query("select tab_id from session_stress_base"), []);
    const stored = async () => {
      const [row] = await sql.query<{ entry_json: string }>("select entry_json from hub_cards");
      return (JSON.parse(row!.entry_json) as HubEntry).character;
    };
    assert.deepEqual(await stored(), rebuilt);

    const recoveryFile = await readFile(new URL("../../../scripts/restore-core-rebuild-identity.sql", import.meta.url), "utf8");
    const recovery = recoveryFile.slice(recoveryFile.indexOf("WITH backup"), recoveryFile.indexOf("\\if")).replaceAll(":'character_id'", "$1");
    await db.transaction(async (tx) => {
      const preview = await tx.query(recovery, ["Eva-01"]);
      assert.equal(preview.rows.length, 3);
      await tx.rollback();
    });
    assert.deepEqual(await stored(), rebuilt);
    assert.deepEqual(await sql.query(recovery, ["Somebody-Else"]), []);
    assert.equal((await sql.query(recovery, ["Eva-01"])).length, 3);
    assert.deepEqual(await stored(), { ...rebuilt, ...original });
    assert.deepEqual(await sql.query(recovery, ["Eva-01"]), []);
  } finally {
    await db.close();
  }
});
