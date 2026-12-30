import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { cashBalance } from "./cash.ts";
import { starterGear } from "./gear.ts";
import { commitPackAddition } from "./pack-purchase.ts";
import type { Character, Downtime } from "./types.ts";

test("starting cash comes from class and preserves existing balances, including spent cash", () => {
  assert.equal(cashBalance({ origin: "富人" }), 1000);
  assert.equal(cashBalance({ origin: "平民" }), 80);
  assert.equal(cashBalance({ origin: "貧民" }), 0);
  assert.equal(cashBalance({ origin: "山民", downtime: { cash: 175 } as Downtime }), 175);
  assert.equal(cashBalance({ origin: "富人", downtime: { cash: 0, cashInitialized: true } as Downtime }), 0);
});

test("paid, free and contested pack additions save exactly one item and the correct cash", async () => {
  const db = new PGlite();
  try {
    const sql = { query: async <T>(query: string, params?: unknown[]) => (await db.query<T>(query, params)).rows } as Sql;
    await db.exec("create table hub_cards (tab_id text primary key, entry_json text not null, updated_at bigint not null, source text not null)");
    const character = { tabId: "Test-01", origin: "平民", coreRebuild: 1, gear: starterGear() } as Character;
    await sql.query("insert into hub_cards values ('test-01', $1, 1, 'play')", [
      JSON.stringify({ character, updatedAt: 1, source: "play" }),
    ]);

    const buy = { name: "電筒", payment: "paid" as const, purchaseId: "test-buy" };
    const results = await Promise.all([commitPackAddition(sql, "test-01", buy), commitPackAddition(sql, "test-01", buy)]);
    for (const row of results) {
      assert.equal(row.character.downtime?.cash, 0);
      assert.equal(row.character.gear?.pack.length, 1);
      assert.equal(row.character.packRevision, 1);
    }
    await assert.rejects(commitPackAddition(sql, "test-01", { ...buy, purchaseId: "test-expensive" }), /現金不足/);
    const free = await commitPackAddition(sql, "test-01", { name: "帳篷（4個位）", payment: "free", purchaseId: "test-free" });
    assert.equal(free.character.downtime?.cash, 0);
    assert.equal(free.character.gear?.pack.length, 2);
    const next = await commitPackAddition(sql, "test-01", { name: "帳篷（4個位）", payment: "free", purchaseId: "test-free-2" });
    assert.equal(next.character.gear?.pack.length, 3);
    await assert.rejects(commitPackAddition(sql, "test-01", { name: "帳篷（4個位）", payment: "free", purchaseId: "test-full" }), /10 Slot/);
    // 買咗入唔到背包 -> storage；再買同一 purchaseId 唔重複
    await sql.query("update hub_cards set entry_json = $1 where tab_id = 'test-01'", [
      JSON.stringify({ character: { ...next.character, downtime: { cash: 500, cashInitialized: true } }, updatedAt: 2, source: "play" }),
    ]);
    const stored = await commitPackAddition(sql, "test-01", { name: "帳篷（4個位）", payment: "paid", purchaseId: "test-storage" });
    assert.equal(stored.character.gear?.pack.length, 3);
    assert.equal(stored.character.gear?.storage?.length, 1);
    assert.equal(stored.character.gear?.storage?.[0]?.bought, true);
    const again = await commitPackAddition(sql, "test-01", { name: "帳篷（4個位）", payment: "paid", purchaseId: "test-storage" });
    assert.equal(again.character.gear?.storage?.length, 1);
  } finally {
    await db.close();
  }
});
