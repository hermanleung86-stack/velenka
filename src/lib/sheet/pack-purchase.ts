import type { Sql } from "../db.ts";
import { cashBalance } from "./cash.ts";
import { canPack, type PackItem } from "./gear.ts";
import type { HubEntry } from "./hub.ts";
import { PACK_CATALOG } from "./pack-catalog.ts";
import { ensureCharacter } from "./parse.ts";

export type PackAddition = { purchaseId: string; name: string; payment: "paid" | "free" };

export async function commitPackAddition(sql: Sql, key: string, request: PackAddition) {
  const template = PACK_CATALOG.find((item) => item.name === request.name);
  if (!template) throw new Error("道具不在目錄內");
  if (request.payment === "paid" && !template.price) throw new Error("這件道具沒有標價");
  const cost = request.payment === "paid" ? template.price : 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [record] = await sql.query<{ entry_json: string; updated_at: number }>(
      "select entry_json, updated_at from hub_cards where tab_id = $1", [key],
    );
    if (!record) throw new Error("角色資料還在載入，請稍後再試");
    const previous = JSON.parse(record.entry_json) as HubEntry;
    const character = ensureCharacter(previous.character);
    if (!character.gear || !character.downtime || character.coreRebuild !== 1) {
      throw new Error("角色需要先完成重整");
    }
    if (character.gear.pack.some((item) => item.id === request.purchaseId)) return previous;
    if ((character.gear.storage ?? []).some((item) => item.id === request.purchaseId)) return previous;
    const item: PackItem = { id: request.purchaseId, name: template.name, slots: template.slots, ownership: "personal", bought: request.payment === "paid", temporary: request.payment === "free" };
    const check = canPack(character.gear, item);
    // 買咗嘅道具入唔到背包就入 storage，唔會買唔到／唔見；臨時（免費）先照舊擋。
    const toStorage = !check.ok && request.payment === "paid";
    if (!check.ok && !toStorage) throw new Error(check.reason);
    const balance = cashBalance(character);
    if (balance < cost) throw new Error("現金不足");
    const row: HubEntry = {
      ...previous,
      source: "play",
      updatedAt: Math.max(Date.now(), Number(record.updated_at) + 1),
      character: {
        ...previous.character,
        packRevision: (previous.character.packRevision ?? 0) + 1,
        downtime: { ...character.downtime, ...previous.character.downtime, cash: balance - cost, cashInitialized: true },
        gear: toStorage
          ? { ...character.gear, storage: [...(character.gear.storage ?? []), item] }
          : { ...character.gear, pack: [...character.gear.pack, item] },
      },
    };
    const saved = await sql.query(
      `update hub_cards set entry_json = $2, updated_at = $3, source = 'play'
       where tab_id = $1 and entry_json = $4 returning tab_id`,
      [key, JSON.stringify(row), row.updatedAt, record.entry_json],
    );
    if (saved.length) return row;
  }
  throw new Error("角色資料剛更新，請再試一次");
}
