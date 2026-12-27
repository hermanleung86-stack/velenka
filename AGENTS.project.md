# VELENKA 更新規則

發佈失敗同「更新咗但網站仲係舊」只准用下面嘅做法。市民檔案室、登入、舊連結唔好改。

## 圖片

- 換圖之後，`public/home/index.html` 入面所有 `/home/assets/` 網址必須換新 `?v=`。同一個檔名、舊 `?v=` 會令瀏覽器同 CDN 繼續顯示舊圖。
- `?v=` 由圖片內容計出。圖片冇變就唔好改版本，避免無意義嘅全站快取失效。
- `/home` 同 `/home/index.html` 唔好長期快取。圖片可以長期快取，因為網址版本會變。

## 上傳 zip

- 只有檔名包含 `velenka-home-assets` 嘅 zip 先解壓去 `public/home/assets/`。角色卡、圖示、背景、舊遷移包唔好倒入主頁圖庫。
- 多過一個主頁圖包時，只裝最新嗰個。
- 其他上傳先複製去暫存，再從發佈資料夾刪走，唔好解壓進網站。
- zip 本身唔好發佈。`public/spells/velenka-spells-images.zip` 只留喺預覽，正式站唔好出現下載連結，呢個 zip 亦唔好打進發佈包。
- 唔好再加第二個會發佈嘅大 zip。新圖解壓成單獨檔案就得。

## 發佈體積

- 發佈前刪走 `attachments`、`screenshots`、`artifacts`、`exports`、`public/downloads`、`public/shots` 同埋其餘 zip。
- 來源大約 85MB、輸出大約 90MB。超標先壓縮 `public/` 嘅大圖，唔好靠留下 zip。

## 框架

- `@tanstack/react-start` 必須係 1.168.60 或更新。再舊，Vercel 會拒絕發佈。
- 發佈腳本若見到版本過舊，先升級再繼續。唔好帶住舊版本發佈。
