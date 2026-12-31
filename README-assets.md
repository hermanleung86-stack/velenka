# VELENKA 資產（.b64）解碼說明

GitHub connector 推唔到 binary，所以更新包入面嘅 binary 資產以 `.b64` 文字檔形式放喺 repo，攞到 code 之後喺項目根目錄行 decode script 還原原檔。

## 要行兩個 script（次序不限）

```
node scripts/decode-wardrobe-images.mjs
node scripts/decode-assets.mjs
```

- `decode-wardrobe-images.mjs`：還原更衣室 117 張圖 `public/wardrobe/*.webp`（40 套裝、21 武器 R、56 背包飾物），用 `public/wardrobe/manifest.json` 逐檔驗 MD5。成功輸出 `decoded 117 wardrobe images, all MD5 verified`。
- `decode-assets.mjs`：還原其餘 129 件資產，用 `public/assets-manifest.json` 逐檔驗 size + MD5：
  - 場景圖 40：`public/scenes/districts/**/*.webp`
  - 音樂 73：`public/music/*.mp3`
  - 音效 15：`public/sfx/*.mp3`
  - NPC 圖 1：`public/npc/sato.webp`

  成功輸出 `decoded 129/129 assets, all MD5 verified`；有任何失敗會列出檔名並以非零 exit code 結束。

## 備註

- 大堂圖 `public/hall/*.webp`（20 張）原本已喺 GitHub 係原檔，唔使解碼。
- 解碼後 `.b64` 檔可以保留（唔影響運行）或者刪除；兩個 script 都可以重複行。
- 原檔路徑同檔名即係 code 引用嘅路徑，唔使改任何 code。
