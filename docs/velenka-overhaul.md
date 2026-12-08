# VELENKA 改造狀態

分支：`dev/wardrobe-overhaul`。基準 `e5fbe4f`。沒有推上 GitHub，也沒有動正式 Neon。

## 規則 Batch 1

分支 `dev/rules-batch-1`。沒有合併 `main`，沒有部署，沒有改正式資料庫，也沒有把舊角色改成新 HP。

- 新建角把普通人 5、4、3、3、2、1 或術士 4、3、3、2、2、1 自由分到六項能力。
- 新卡最大生命 = 6 + 基本體術。六個部位另外計算，不是總和。舊卡讀檔、登入、開卡都不遷移。
- 對照表在站內「HP 遷移預覽」。只顯示，不寫入。
- 遷移草案：滿血維持滿血；受傷保留已損失生命；生命 0 維持 0；已死亡保留死亡；舊上限 0 或資料缺失標異常；若會把活人變成 0，要 GM 確認。沒有部位紀錄不推測。有規則版本，避免重複遷移。`commitHpMigration` 只在測試裡對副本運算，沒有接到存檔。
- 畫面上的「防禦／承受」改稱「耐力／承受」。舊專長和 Training 原文還在。
- Apps Script 來源版本 `batch1-attrs-1` 只放在程式裡，沒有部署到正式試算表。

## 規則 Batch 2

分支 `dev/rules-batch-2`。武器 V6、統一護甲 V4、盾牌 V7、品質耐久、維修、10 Slot 背包和 L0–L4。Playtest Baseline。舊武器和護甲欄不自動轉換。試算畫面在裝備頁。

## 規則 Batch 3

分支 `dev/rules-batch-3`。沒有合併，沒有部署，沒有改正式角色。戰鬥結算在測試頁，和角色卡共用 Batch 2 的裝備函式，也共用 Batch 1 的平行 HP。Energy 公式和精神壓力公式沒有改。術式、衣櫃、正式 Apps Script、正式資料庫都沒有動。

- 檢定＝骰值＋屬性＋Origin＋同類 Training 最高一項＋狀態＋情境。優勢和劣勢按來源抵消。Experience 只當一個優勢來源。App 不代擲。
- 玩家先攻是骰值加上閃避／反應。NPC 先攻由 GM 填固定值。Main、Bonus、移動、Reaction 分開記。Reaction 在自己回合開始恢復。基本移動 1 Zone。
- 玩家打 NPC 對固定防禦 DC。NPC 打玩家時先選 Dodge 或 Block。Dodge 不耗 Reaction。Block 耗 Reaction、不擲骰，盾 1:1 吸收後才進護甲。
- 固定傷害，不擲傷害骰。自然 20 和命中質量的加傷不疊加。遠程每 Main 扣 1 耐久；近戰每次打中扣 1；徒手沒有耐久；雙持不自動扣。
- 總 HP 到 0 進入瀕死，三次失敗才標死亡，不刪角色。重創、故障、部位歸零只提示，不套用還沒確認的懲罰。

## 規則 Batch 3.5

分支 `dev/rules-batch-3-5`。沒有合併，沒有部署，沒有改正式角色或正式資料庫。

測試場在隔離檔 `.data/encounter-lab.json`。正式 `migrations/` 沒有新檔。建議表結構在 `docs/encounter-lab.sql`，未執行。

結算仍走 `previewFight` 和 `commitFight`。預覽不寫檔。確認用同一結算 ID，版本不符就整筆取消。

## 規則 Batch 3.6

分支 `dev/rules-batch-3-6`。沒有合併 `main`，沒有部署，沒有改正式資料庫，也沒有改正式角色。

原有角色卡路由 `/c/$id` 接上 Batch 1 的平行 HP 和 Batch 2 的武器、護甲、盾、背包。沒有改版面。紙娃娃和部位加減都還在。Encounter Lab 和 Combat Desk 仍是獨立測試頁，玩家不用先建場或輸入骰值。

- 總生命 = 6 + 基本體術。六個部位用 `partMaxFromBody`，分開顯示，不是總和。減號打開傷害窗。普通傷害走 `recordedHarm`（同一套 `strike`）。直接傷害只走 `applyHpDamage`，不扣耐久。加號只加該部位 1 點，不改總生命。
- 有新裝備欄，或生命公式已是 3 時，24 項技能從屬性基本值加 Temp（只限體術、靈巧），再加強項或弱點。不再讀 skillValue。舊卡仍用 skillValue 加舊護甲懲罰。先攻等於閃避／反應這個數，不再用舊先攻欄加靈巧懲罰。移動力顯示已確認的 1 Zone，不受靈巧加減。跳躍沒有已確認的新公式，新卡只顯示原欄，不套舊傷勢。
- 新裝備單據只顯示新武器、護甲、盾和背包。舊武器骰和舊裝備操作留在資料裡，不畫在這張單據上。護甲列已分配和剩餘 AP。耐久按既有比例上色，0 顯示失效。
- 隔離測試卡 `sheetlab-lin` 存在 `.data/sheet-lab.json`。首頁「規則測試卡」可直接打開。建議表在 `docs/sheet-lab.sql`，未執行，也不在 `migrations/`。
- 測試主人憑證只放在瀏覽器 `sessionStorage`，只對這個隔離 id 有效。正式 `updateCharacterFn` 對 `sheetlab-` 直接拒絕，不寫正式資料。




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
