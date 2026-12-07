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

## manifest 示例

見 [outfit-manifest.example.json](./outfit-manifest.example.json)。`body` 和 `head` 換成 data URL。一次最多 12 組。
