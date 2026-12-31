# 更衣室圖片（.b64）

GitHub connector 推唔到 binary，所以 117 張更衣室圖（40 套裝、21 武器 R、56 背包飾物）以 `.b64` 文字檔形式放喺 `public/wardrobe/`。

Grok 攞到 code 之後，喺項目根目錄行一次：

```
node scripts/decode-wardrobe-images.mjs
```

就會還原 `public/wardrobe/*.webp` 原圖（code 引用嘅路徑同檔名），並用 `public/wardrobe/manifest.json` 逐檔驗證 MD5。解碼後 `.b64` 檔可以保留，唔影響運行。
