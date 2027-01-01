# 月光醫學靜態站

獨立靜態站，收錄《月光醫學｜第七臨床研究中心》三十張場景圖與二樓入場短片。

來源：`public/scenes/moonlight/`。主站 Velenka 不必把這些大圖打進應用發佈包。

## 路徑

- 原檔：`/scenes/moonlight/<原本中文檔名>`
- ASCII 別名：`/scenes/moonlight/01.png` … `/scenes/moonlight/30.png`
- 舊圖庫別名：`/scenes/districts/probe-fearless/01-moonlight-clinic.png` 等
- 短片：`/scenes/moonlight/VELENKA_2F_The_Fourth_Bed.mp4`
- 清單：`/manifest.json`

中文檔名請做 URL encode。`<img>` / `<video>` 可直接跨域引用；若用 `fetch()` 或 canvas，靜態站需帶 `Access-Control-Allow-Origin: *`。

重建：`python3 scripts/build-moonlight-static.py`
