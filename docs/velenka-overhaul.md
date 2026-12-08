# VELENKA 改造狀態

分支：`dev/wardrobe-overhaul`。基準 `e5fbe4f`。沒有推上 GitHub，也沒有動正式 Neon。

## 規則 Batch 1

分支 `dev/rules-batch-1`。沒有合併 `main`，沒有部署，沒有改正式資料庫，也沒有把舊角色改成新 HP。

- 新建角把普通人 5、4、3、3、2、1 或術士 4、3、3、2、2、1 自由分到六項能力。
- 新卡最大生命 = 6 + 基本體術。六個部位另外計算，不是總和。舊卡讀檔、登入、開卡都不遷移。
- 對照表在站內「HP 遷移預覽」。只顯示，不寫入。
- 畫面上的「防禦／承受」改稱「耐力／承受」。舊專長和 Training 原文還在。


## 已完成

- GM 不再用共用密碼。伺服器只認環境變數 `GM_USER_IDS` 裡的登入 user id。名單是空的就拒絕 GM 操作。
- 角色寫入要麼是主人，要麼是 GM。
- 玩家列表、改擁有者、刪角色、清角色庫、改規則、發信、衣櫃寫入都要 GM session。
- 找回密碼不再透露電郵或找回方式。電話和安全問題不能單獨重設。安全碼 30 分鐘、用過即刪、錯 5 次作廢。
- 更衣室新增「造型」：選衣服、選姿勢會先預覽已匯入的全身或頭像，再按套用才寫進角色卡。沒有圖就保持上一張。GM 可在同一畫面匯入一組全身和頭像。
- 秋澄「原長外套＋自然站立」和「便服＋自然站立」已用標明 TEST 的測試圖走完：GM 上傳、預覽不改正式造型、套用、重整後讀回、收藏、換回。正式圖還沒有。規格在 `docs/gpt-outfit-spec.md`。
- 舊的 `/api/wardrobe-next` 生圖入口已關閉。每日試算表寫入不再接受未登入的 GET。
- `npm run build` 不再自動跑 migration。正式遷移要另外批准後執行 `npm run db:migrate`。

## 待素材

- 秋澄六個組合的透明全身和頭像。規格在 `docs/gpt-outfit-spec.md`。
- 學院制服、街區便服、邊防外套、禮服的共用圖層。

## 待規則裁定

- 戰鬥自動結算只做哪一種普通攻擊和哪一種術式。
- 新的 AI 影片要不要留。現有 `editMotionFn` 仍會呼叫 xAI 影片，這次沒有刪。

## 待外部驗證

- 正式站設 `GM_USER_IDS` 後，用 GM 帳號登入才能操作後台。
- 郵件是否真的寄出。沒有信箱時，安全碼只在 GM 的玩家列表裡。
- Vercel 的 build 如果仍依賴舊的「build 完自動 migration」，合併前要改成單獨執行。

## 待正式批准

- 合併 `main`、正式部署、正式 Neon migration。
- Git 歷史裡的舊密碼和公開 ZIP 副本。這次沒有改歷史。
- `public/downloads/velenka-site.zip` 已從開發分支和下載頁移除，下一次建置不會再帶這個檔。Git 歷史、`main`、以及本機 `artifacts/velenka-site.zip` 仍有舊檔。正式清除歷史和 webhook 輪換要另外批准。

## 第一位 GM

在 Vercel 的 Production 環境加上 `GM_USER_IDS`，值是 Better Auth 的 user id，多人用逗號分開。不要把這份名單寫進程式。
