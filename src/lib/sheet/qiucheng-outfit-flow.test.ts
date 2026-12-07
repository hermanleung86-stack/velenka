import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { unlockAdmin } from "../admin-gate.ts";
import { isConfiguredGm } from "../auth/gm-allowlist.ts";
import { getSql } from "../db.ts";
import { cardBodySrc, cardHeadSrc, partyBodySrc, stageCutoutKind } from "./look-read.ts";
import { imageGenerationClosed } from "./image-gen-policy.ts";
import {
  applyOutfit,
  favoriteOutfit,
  importOutfitPlates,
  previewOutfit,
  readOutfitState,
  revertOutfit,
} from "./outfit.ts";

function testPng(rgb: string) {
  const b64 = execFileSync(
    "python3",
    [
      "-c",
      `from PIL import Image, ImageDraw
import base64, io
im=Image.new("RGBA",(64,96),(0,0,0,0))
d=ImageDraw.Draw(im)
d.rectangle([4,4,60,92], fill=(${rgb},255))
d.text((8,40), "TEST", fill=(255,255,255,255))
buf=io.BytesIO(); im.save(buf,"PNG")
print(base64.b64encode(buf.getvalue()).decode())`,
    ],
    { encoding: "utf8" },
  ).trim();
  return `data:image/png;base64,${b64}`;
}

const TAB = "qiucheng-01";
const NAME = "秋澄";

test("秋澄兩套測試圖：上傳、預覽、套用、收藏、換回", async () => {
  const coatBody = testPng("90,40,20");
  const coatHead = testPng("160,90,40");
  const casualBody = testPng("30,50,90");
  const casualHead = testPng("70,110,160");
  const plates = [
    { characterId: "qiucheng", outfitId: "qiucheng-coat", poseId: "stand" as const, body: coatBody, head: coatHead },
    { characterId: "qiucheng", outfitId: "qiucheng-casual", poseId: "stand" as const, body: casualBody, head: casualHead },
  ];

  process.env.GM_USER_IDS = "";
  await assert.rejects(() => importOutfitPlates("gm-test", plates), /只有 GM/);
  await assert.rejects(() => importOutfitPlates("player-qiu", plates), /只有 GM/);

  process.env.GM_USER_IDS = "gm-test";
  await assert.rejects(() => importOutfitPlates("player-qiu", plates), /只有 GM/);
  const saved = await importOutfitPlates("gm-test", plates);
  assert.deepEqual(saved.saved, ["qiucheng:qiucheng-coat:stand", "qiucheng:qiucheng-casual:stand"]);

  await assert.rejects(
    () => previewOutfit("player-qiu", { tabId: TAB, name: NAME, outfitId: "qiucheng-coat", poseId: "stand", slot: "body" }),
    /主人或 GM/,
  );
  const sql = await getSql();
  await sql.query(
    `insert into player_profile (user_id, handle, email, ledger) values ($1,$2,'','{}')
     on conflict (user_id) do update set handle = excluded.handle, ledger = excluded.ledger`,
    ["player-qiu", "qiucheng"],
  );
  await sql.query(
    `insert into player_profile (user_id, handle, email, ledger) values ($1,$2,'','{}')
     on conflict (user_id) do update set handle = excluded.handle`,
    ["player-other", "otherone"],
  );

  await assert.rejects(
    () => previewOutfit("player-other", { tabId: TAB, name: NAME, outfitId: "qiucheng-coat", poseId: "stand", slot: "body" }),
    /主人或 GM/,
  );

  const before = await readOutfitState(TAB);
  assert.equal(before.style, null);
  const preview = await previewOutfit("player-qiu", {
    tabId: TAB,
    name: NAME,
    outfitId: "qiucheng-coat",
    poseId: "stand",
    slot: "body",
  });
  assert.equal(preview.ready, true);
  const afterPreview = await readOutfitState(TAB);
  assert.equal(afterPreview.style, null);
  assert.equal(afterPreview.body, "");

  const casualPreview = await previewOutfit("player-qiu", {
    tabId: TAB,
    name: NAME,
    outfitId: "qiucheng-casual",
    poseId: "stand",
    slot: "body",
  });
  assert.equal(casualPreview.ready, true);
  if (preview.ready && casualPreview.ready) assert.notEqual(preview.data, casualPreview.data);

  const ledgerBefore = await sql.query<{ ledger: string }>(`select ledger from player_profile where user_id = $1`, ["player-qiu"]);
  const applied = await applyOutfit("player-qiu", { tabId: TAB, name: NAME, outfitId: "qiucheng-coat", poseId: "stand" });
  assert.match(applied.wornBody, /worn/);
  assert.match(applied.wornZoom, /wornzoom/);
  const worn = await readOutfitState(TAB);
  assert.equal(worn.style?.outfit_id, "qiucheng-coat");
  assert.equal(worn.style?.pose_id, "stand");
  if (preview.ready) assert.equal(worn.body, preview.data);

  const fav = await favoriteOutfit("player-qiu", {
    tabId: TAB,
    name: NAME,
    outfitId: "qiucheng-casual",
    poseId: "stand",
    on: true,
  });
  const kept = await readOutfitState(TAB);
  assert.equal(kept.style?.outfit_id, "qiucheng-coat");
  assert.equal(kept.favorites.includes(fav.lookKey), true);

  await applyOutfit("player-qiu", { tabId: TAB, name: NAME, outfitId: "qiucheng-casual", poseId: "stand" });
  const switched = await readOutfitState(TAB);
  assert.equal(switched.style?.outfit_id, "qiucheng-casual");
  if (casualPreview.ready) assert.equal(switched.body, casualPreview.data);
  const headPreview = await previewOutfit("player-qiu", {
    tabId: TAB,
    name: NAME,
    outfitId: "qiucheng-casual",
    poseId: "stand",
    slot: "head",
  });
  if (headPreview.ready) assert.equal(switched.head, headPreview.data);

  const card = {
    wornBody: applied.wornBody.replace("qiucheng-coat", "shown"),
    wornZoom: "/api/character-cutout/qiucheng-01?kind=wornzoom",
    bodyPortrait: "/old-body",
    zoomPortrait: "/old-zoom",
    portrait: "/old-portrait",
  };
  card.wornBody = "/api/character-cutout/qiucheng-01?kind=worn";
  assert.equal(cardHeadSrc(card), card.wornZoom);
  assert.equal(cardBodySrc(card), card.wornBody);
  assert.equal(partyBodySrc(card), card.wornBody);
  assert.equal(stageCutoutKind("body", { worn: 9, body: 3 }), "worn");
  assert.equal(stageCutoutKind("zoom", { wornzoom: 8, zoom: 2 }), "wornzoom");

  await revertOutfit("player-qiu", TAB);
  const back = await readOutfitState(TAB);
  assert.equal(back.style, null);
  assert.equal(back.body, "");
  assert.equal(back.head, "");
  assert.equal(cardHeadSrc({ zoomPortrait: "/old-zoom", portrait: "/old-portrait" }), "/old-zoom");
  assert.equal(partyBodySrc({ bodyPortrait: "/old-body" }), "/old-body");

  const ledgerAfter = await sql.query<{ ledger: string }>(`select ledger from player_profile where user_id = $1`, ["player-qiu"]);
  assert.equal(ledgerAfter[0]?.ledger, ledgerBefore[0]?.ledger);
});

test("造型流程不呼叫 xAI 生圖", () => {
  assert.throws(() => imageGenerationClosed(), /不再呼叫 Grok 生圖/);
  const source = readFileSync(new URL("./outfit.ts", import.meta.url), "utf8");
  assert.equal(source.includes("api.x.ai"), false);
  assert.equal(source.includes("images/generations"), false);
});

test("共用密碼不能開門，每日試算表只讓名單上的 GM", () => {
  assert.equal(unlockAdmin("any-pin"), false);
  assert.equal(isConfiguredGm(null, ""), false);
  assert.equal(isConfiguredGm("player-qiu", ""), false);
  assert.equal(isConfiguredGm("player-qiu", "gm-test"), false);
  assert.equal(isConfiguredGm("gm-test", "gm-test"), true);
  const route = readFileSync(new URL("../../routes/api/daily-sheet-push.ts", import.meta.url), "utf8");
  const gate = route.indexOf("isConfiguredGm");
  const push = route.indexOf("ensureDailySheetPush");
  assert.ok(gate > 0 && push > gate);
});
