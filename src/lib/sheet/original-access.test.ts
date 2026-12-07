import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getSql } from "../db.ts";
import { cardHeadSrc, partyBodySrc, stageCutoutKind } from "./look-read.ts";
import { originalImageResponse, saveOriginalToDb } from "./portrait-db.ts";
import { stablePortraitUrl } from "./portrait-url.ts";

const TAB = "qiu-01";

test("私人原圖只給主人或 GM，公開畫面不讀原圖", async () => {
  process.env.GM_USER_IDS = "gm-test";
  const bytes = new Uint8Array(64);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  await saveOriginalToDb(TAB, bytes, "image/png");
  await originalImageResponse("other-player", TAB);
  const sql = await getSql();
  await sql.query(
    `insert into player_profile (user_id, handle, email, ledger) values ($1,$2,'','{}')
     on conflict (user_id) do update set handle = excluded.handle`,
    ["owner-qiu", "qiu"],
  );
  await sql.query(
    `insert into player_profile (user_id, handle, email, ledger) values ($1,$2,'','{}')
     on conflict (user_id) do update set handle = excluded.handle`,
    ["other-player", "otherone"],
  );

  const visitor = await originalImageResponse(null, TAB);
  const stranger = await originalImageResponse("other-player", TAB);
  const owner = await originalImageResponse("owner-qiu", TAB);
  const gm = await originalImageResponse("gm-test", TAB);
  assert.equal(visitor.status, 404);
  assert.equal(stranger.status, 404);
  assert.equal(owner.status, 200);
  assert.equal(owner.headers.get("cache-control"), "private, no-store");
  assert.equal(gm.status, 200);
  assert.equal(gm.headers.get("cache-control"), "private, no-store");

  const shown = {
    wornBody: "/api/character-cutout/qiu-01?kind=worn",
    wornZoom: "/api/character-cutout/qiu-01?kind=wornzoom",
    bodyPortrait: "/api/character-cutout/qiu-01?kind=body",
    portrait: `/api/character-original/${TAB}`,
  };
  assert.equal(cardHeadSrc(shown), shown.wornZoom);
  assert.equal(partyBodySrc(shown), shown.wornBody);
  assert.equal(stageCutoutKind("body", { worn: 4, body: 1 }), "worn");
  assert.equal(
    stablePortraitUrl(TAB, `/api/character-original/${TAB}`),
    `/api/character-portrait/${encodeURIComponent(TAB)}`,
  );
  assert.equal(stablePortraitUrl(TAB, shown.wornBody), shown.wornBody);

  const route = readFileSync(new URL("../../routes/api/character-original.$id.ts", import.meta.url), "utf8");
  assert.equal(route.includes("originalImageResponse"), true);
  assert.equal(route.includes("public, max-age"), false);
  const wardrobe = readFileSync(new URL("../../routes/api/wardrobe.$id.ts", import.meta.url), "utf8");
  assert.equal(wardrobe.includes("character-original"), false);
  assert.equal(wardrobe.includes("loadWardrobeImage"), true);
  const look = readFileSync(new URL("./look-read.ts", import.meta.url), "utf8");
  const party = readFileSync(new URL("../party-photo.ts", import.meta.url), "utf8");
  const stage = readFileSync(new URL("../../components/stage-desk.tsx", import.meta.url), "utf8");
  assert.equal(look.includes("character-original"), false);
  assert.equal(party.includes("character-original"), false);
  assert.equal(stage.includes("character-original"), false);
});
