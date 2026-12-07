# GPT 製圖規格

網站不再生圖。GPT 交成品，GM 用 `importOutfitPlatesFn` 匯入。測試示意圖不能當正式美術。

## 秋澄參考

已收到「秋澄・黑貓靈探卡」。對照：短棕捲髮、琥珀棕眼、左臉一顆痣、芥末高領、深褐長外套、黑靴、手持舊照片。最終圖層不要卡片字、UI 邊框和背景。

## 首批六個組合

範圍 `qiucheng`。全身與頭像同一造型 ID。

| 衣服 | 姿勢 | look key |
|---|---|---|
| 原長外套 `qiucheng-coat` | 自然站立 `stand` | `qiucheng:qiucheng-coat:stand` |
| 原長外套 | 拿照片 `photo` | `qiucheng:qiucheng-coat:photo` |
| 原長外套 | 抱臂 `arms` | `qiucheng:qiucheng-coat:arms` |
| 便服 `qiucheng-casual` | 自然站立 | `qiucheng:qiucheng-casual:stand` |
| 便服 | 拿照片 | `qiucheng:qiucheng-casual:photo` |
| 便服 | 抱臂 | `qiucheng:qiucheng-casual:arms` |

## 檔案

- 格式：PNG，透明背景
- 全身：直向，人物腳近底、頭上留少許空
- 頭像：腰以上，同一套衣服和姿勢
- 不要白邊、文字、卡片框
- 共用衣服的範圍寫 `shared`，角色專屬寫角色 tab id 或 `qiucheng`

## 這次要交的兩套

只做自然站立。另外四個姿勢先不要畫。圖上不要字、不要卡片框、背景要透明。下面檔名是建議檔名，不是網址。

| 檔名 | 內容 | 配對 |
|---|---|---|
| `qiucheng-coat-stand-body.png` | 原長外套，自然站立，全身 | `characterId=qiucheng`，`outfitId=qiucheng-coat`，`poseId=stand`，欄位 `body` |
| `qiucheng-coat-stand-head.png` | 同一套外套、同一站姿，腰以上 | 同一組，欄位 `head` |
| `qiucheng-casual-stand-body.png` | 便服，自然站立，全身 | `characterId=qiucheng`，`outfitId=qiucheng-casual`，`poseId=stand`，欄位 `body` |
| `qiucheng-casual-stand-head.png` | 同一套便服、同一站姿，腰以上 | 同一組，欄位 `head` |

匯入時把 PNG 轉成 `data:image/png;base64,...`，放進 [outfit-manifest.example.json](./outfit-manifest.example.json) 的 `body` 和 `head`。一次可以兩組一起交。

套用之後：`head` 給角色卡頭像，`body` 給舞台和合照。沒按套用之前，正式造型不變。

目前網站裡用來走流程的圖是畫面上寫著 TEST 的色塊，不是秋澄的正式圖。

