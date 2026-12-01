# Session Log
<!-- Archives: dev/archive/ — entries moved when >400 lines or oldest entry >30 days -->

<!-- ack:section:session-log-preamble -->

> **Handoff role**: This log is the trace-back / audit trail layer. Handoff capability rests on `dev/SESSION_HANDOFF.md`. The next AI session can continue by reading `AGENTS.md` + `dev/SESSION_HANDOFF.md` + `dev/PROJECT_INDEX.md` + needed rule packs; reading this log is not required for continuity. Each closeout applies `dev/rules/closeout.md` `## Maintenance Trigger Check`; that owner defines the current thresholds and archive discipline.

Add new session entries at the top. Record what actually happened in the session; do not copy old completed work forward as new work.

This log carries recent evidence, not current state. Put the current objective, next action, risks, and workspace identity in `dev/SESSION_HANDOFF.md`.

Keep recent entries concise. If older entries no longer affect the next action and the current maintenance assessment establishes cleanup is required, reduce them to short dated indexes that point to the durable source of truth. Archive long error output, validation detail, or research trails only when actual maintenance requires it; do not create an archive directory by default.

When current work requires a log entry, record whether relevant older detail was kept, summarized, or archived, and any actual maintenance or unresolved preservation risk. Do not create an entry solely for a size advisory. Do not remove validation evidence or unresolved risks. The full opening message never belongs in this log.

<!-- ack:section:session-log-entry-template -->

## Entry Template

````markdown
<!-- ack:log-entry:start -->
## <YYYY-MM-DD> — <short session title>

- **ID:** <agent_or_session_id>
- **Summary:** <one sentence>
- **Changed:** <files changed, or none>
- **Done:** <work completed this session>
- **QC:** <checks run and results, or why not run>
- **Evidence disposition:** <one-time only / kept as recent trace evidence / absorbed into handoff / indexed in PROJECT_INDEX / promoted to PROJECT_DECISIONS / promoted to rule pack>
- **Sync:** <doc/external sync status>
- **Pending:** <next work>
- **Risks:** <known risks or none>
- **Log maintenance:** <actual maintenance action, preservation risk, or not_applicable>
- **Opening-message mirror:** <regenerated and verified / blocked; full text omitted by design>
<!-- ack:log-entry:end -->
````

---

<!-- ack:log-entry:start -->

## 2026-12-01 Session 259 — 數學課程文件 10 份換 2026 年 11 月版、科學證書清單重新入庫、下游檢查工具修正

- **ID:** S259（Opus 5.5）
- **Summary:** 處理監察 Issue #157／#158：教育局 2026 年 11 月修訂 10 份數學課程文件（數學建模），全部重新入庫並把標題加上更新年份；科學證書指定課程清單重新入庫；電腦科只確認基線。
- **Changed:** `dev/source/source_registry.json`、`dev/vault/repage_pdfs.py`（`REFRESH_S259`）、11 個 vault 抽取、`app.html`、`guidelines.json`、`index.html`、`README.md`、`stats.json`、`update_log.json`、`dev/source/check_downstream_sync.py`（PR #159、#161、#162）；收工文件。
- **Done:**
  - 數學：逐頁比對 10 份皆有實質改動；備份 685 列 → 刪 685 寫 750（10 份 `OK`）；registry 與 vault 檔頭 `# url:` 改新網址；標題加「（2026年11月更新）」，Supabase 750 列 `title` PATCH 並讀回。
  - 科學證書清單：備份 17 列 → 刪 17 寫 18；`cs_curr` 0 片段只 `--ack`。
  - `check_downstream_sync.py`：缺 `checklists_bundle.json` 不再中止。
  - 更新日誌兩條改精簡寫法（Leonard 要求）。
- **QC:** `check_downstream_sync` MUST_UPDATE 0；漂移 ERROR 類 0；`--ack` 13 個來源；CI `build`／`build-gate` 三個 PR 皆通過；線上 `x-probe` 實查取回新版片段、新連結與新標題；Leonard 確認網站正常。
- **Evidence disposition:** absorbed into handoff（`## Validation / QC` S259、`## Open Priorities` 2、5、Push 邊界一句）；備份在本機 `dev/init_backup/20261201_163941_UTC/`、`20261201_165534_UTC/`。
- **Sync:** Project index confirmed（Branch / commit）；Doc sync registry confirmed（S259 區塊）；CHANGELOG／版本 not_applicable（無前端版本改動）。
- **Pending:** 流量核實（S259 未做）；科學證書清單搜不到（路由）；Search Console；一月重建向量索引與停用舊網址。
- **Risks:** #162 以 `gh pr merge --auto` 合併時 `build` 仍在跑（事後通過）；Supabase egress 寬限至 2026-12-24 不變。
- **Log maintenance:** `session_log_maintenance.py --check` trigger=False（205 行、8 條），無需歸檔。
- **Opening-message mirror:** 由唯一開場區塊重生並核對；全文按規定不在本檔。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-30 Session 258 — 通告系統連結改新網址、minny.app 作品上架、Supabase 流量核實、overlay 指紋式重讀

- **ID:** S258（Opus 5.5；工作 2026-11-29，收工 2026-11-30 UTC）
- **Summary:** 完成 Open Priorities ①（通告系統連結 v3.1.5）與 ⓪（流量核實），把本平台上架 minny.app 作品目錄，並以 #155 令 overlay 到期重讀先比對指紋；發現每日整批讀取多為 Render 冷啟動預載，#155 實效有限。
- **Changed:** 本 repo：`backend/src/lib/wikiRepository.ts`、`backend/scripts/overlayCacheRegression.ts`、`backend/README.md`、`dev/CODEBASE_CONTEXT.md`（#155 → `87f7b54`）；收工文件。另一項目：通告系統工作區 `8b74608`、後端 repo `b664225`；品牌 repo `236f472`、`3e0b043`。
- **Done:**
  - 起手探針全綠；S257 收工 PR #154 已合併。
  - 通告系統：按鈕與 README 改新網址、v3.1.5、部署 clone 移到 `~/Developer`（舊 clone 在 iCloud，`.git` 1,761 檔被移雲端致 `git fetch` 卡死）；Leonard 批准刪 213 份 iCloud 副本、手動觸發排程；線上 v3.1.5、290 筆、QC PASS。
  - minny.app：上架稿、截圖三張（`x-probe`）、封面；Leonard 逐項決定後寫入 `works.json`、brand-version `2026-11-29.1`；分享頁逐欄核實相同。
  - 流量：`edge_logs` 比較 11-23／11-26／11-29；GitHub Actions 全文讀取 96 → 16 頁／日；估計每日約 400 → 130 MB。
  - #155：指紋式重讀；Leonard 否決伺服器端相似度 RPC（本節）。
- **QC:** 通告系統 `test_version_parity` 13/13、回歸 16/16（三次）；`regression:overlay` 20/20（反向測試轉紅）、`npm run check`、`build`、`regression:grounded` 50/50；CI `build`／`build-gate` 通過；部署後 `/health` `87f7b54` warm 175／360、`x-probe` 實查 8 條。指紋讀取未在線上觀察到（要醒着逾 30 分鐘）。
- **Evidence disposition:** absorbed into handoff（`## Validation / QC` S258、`## Risks / Blockers` 7、`## Open Priorities`）；#155 設計與實效記入 `dev/CODEBASE_CONTEXT.md` 維護紀錄。量度數字為推算（日誌無回應大小），非 Usage Dashboard 實數。
- **Sync:** Project index confirmed（Branch / commit）；Doc sync registry confirmed（S258 區塊）；backend README confirmed；CHANGELOG／版本 not_applicable（無前端版本改動）。
- **Pending:** 核實 #155 指紋讀取與 Usage Dashboard 實數；Search Console；一月重建向量索引與停用舊網址。
- **Risks:** Supabase egress 估計按月約 4 GB，寬限至 2026-12-24；通告系統工作區有其他 session 未提交的兩個檔案；舊部署 clone 未刪；《品牌資料卡》寫 AILit 已列入 `works.json` 但實際沒有（品牌項目，未改）。
- **Log maintenance:** 按 AGENTS §4a 以 `session_log_maintenance.py --apply` 歸檔 12 條至 `dev/archive/SESSION_LOG_2026_Q4.md`（410 → 183 行；總條目 264 守恆）。
- **Opening-message mirror:** 見收工檢查結果；全文按規定不在本檔。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-24 Session 257 — 介面檢查與修正、發佈時預先編譯、Supabase 流量減量

- **ID:** S257（Opus 5.5）
- **Summary:** 按 Leonard 要求檢查電腦、平板、手機介面與效能，分三步修正並上線（v3.4.1–v3.4.3，其中 v3.4.3 改為 GitHub Actions 發佈時預先編譯）；處理 Supabase egress 超額郵件，找出主因並減量；資料庫空間問題定於一月處理。
- **Changed:** `app.html`、`index.html`、`mobile.js`、`README.md`、`CHANGELOG.md`（#149、#150、#151）；新增 `dev/build_site.mjs`、`.github/workflows/deploy_site.yml`（#151）；`dev/CODEBASE_CONTEXT.md`（Hosting）；`dev/ops/playbooks/health-probe.md`（#152）；`dev/source/qc_report.py`、`dev/source/check_registry_drift.py`、`.github/workflows/qc_report.yml`（#153）；治理檔。外部：GitHub Pages 來源改為 GitHub Actions（Leonard 批准，AI 以 `gh api` 執行）。本機：頂層 `.claude/launch.json` 曾暫加一個預覽設定，已移除。
- **Done:**
  - **介面檢查**：報告 https://claude.ai/artifact/QSnozgEvtzBzdeKH4ep1hP （私人）。
  - **#149–#150**：對比、書面語、統計欄；平板 44 px、頁尾貼底。
  - **#151**：Leonard 選「上載時編譯」，否決「提交編譯檔」；同源逐元素比對差異 0；線上搜尋正常、無 Babel。
  - **#152**：探針改讀 `app.js` 版本號。
  - **#153**：漂移檢查只讀三欄（27 → 2.4 MB）；Issue 事件只重寫清單。
- **QC:** 每個 PR `build` 與 `build-gate` 通過後合併；`build_site.mjs --self-test` 4/4；兩個 QC 腳本 `--self-test` ALL PASS；漂移帳改前改後逐行相同；本機預覽 1280／768／375 px；線上 v3.4.3、`app.js`／`app.css` 200、舊網址 308、搜尋正常；每次合併後 `deploy_site.yml` 皆 success。Lighthouse（npx）被權限分類器擋下；Chrome 擴充無回應，改用內置瀏覽器。
- **Evidence disposition:** absorbed into handoff（`## Validation / QC` S257、`## Risks / Blockers` 7、`## Open Priorities`）；發佈方式記入 `dev/CODEBASE_CONTEXT.md` 與 `dev/PROJECT_INDEX.md`。
- **Sync:** Project index confirmed（Branch / commit、前端列、新檔列）；Doc sync registry confirmed（S257 區塊）；README／CHANGELOG／版本 confirmed。
- **Pending:** 核實 Supabase 流量回落；通告系統連結；一月重建向量索引與停用舊網址。
- **Risks:** Supabase egress 寬限至 2026-12-24；資料庫 414／500 MB；新 `qc_report.yml` 流程未在 GitHub 實際運行過。
- **Log maintenance:** 本檔 23 個條目、約 410 行；達 11 條提示，但無實際保存或延續需要，未整理。
- **Opening-message mirror:** regenerated and verified（腳本讀回與開場區塊逐字相同）；全文按規定不在本檔。`closeout-status` 未執行：npx 被權限分類器擋下。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-24 Session 256 — 基線重跑、minny.app 品牌接入、遷往 policychecker.minny.app

- **ID:** S256（Opus 5.5；中段 Sonnet 5.5）
- **Summary:** 重跑 183 題基線（與 S253 逐題相同）；補完 minny.app 品牌接入；調查用量後將網址遷往 `policychecker.minny.app`（v3.4.0），舊網址轉駁至 2027 年 1 月底，並加遷址橫額與加到主畫面；Leonard 定沿用現有設計、不加開場動畫。
- **Changed:** `backend/src/config/env.ts`、`backend/README.md`（CORS）；`CNAME`、`app.html`、`index.html`、`mobile.js`、`mobile.css`、`README.md`、`K1_API_SPEC.md`、`embed-sample.html`、`status-07cc7942c0.html`、`.github/workflows/qc_report.yml`、`robots.txt`、`sitemap.xml`、`CHANGELOG.md`；新增 `brand/BRAND.md`、`move-notice.js`、`manifest.webmanifest`、`dev/source/eval_runs/2026-11-23_s256_gold_prod_baseline.json`；`AGENTS.md`（品牌開工檢查，不在 git，已備份）；治理檔。外部：minny.app DNS（Vercel）、wongfu.net DNS（OrderBox，Leonard）、Vercel 專案 `policychecker-redirect`、GitHub Pages 網域；品牌 repo 的資料卡與 `drafts/2026-11-steady-style/`（未 commit）。
- **Done:**
  - **基線**：生產重跑，132／32、61／103，逐題與 S253 相同。
  - **品牌**：`brand/BRAND.md`、開工檢查、手機版字標（手機版隱藏頁尾）；「穩重」草稿與兩輪重新規劃畫布（示意，未採用）。
  - **用量**：`search_log` 36 次、Cloudflare 30 日 40 到訪（手機 30）；數據不足以按裝置設計。
  - **遷址**：#146 → DNS → #147 → Pages 證書與 HTTPS → OrderBox CNAME → 轉駁；中途修好首頁漏轉駁；發現並處理舊用戶重看導覽。
- **QC:** 每個 PR `build-gate` 通過；`npm run check`；`status_page_test.mjs`；Kit doctor 54/54；本機預覽（橫額、略過導覽、按「知道了」、直接到訪無橫額、手機與電腦）；線上：舊網址五種路徑 308、新網址 200 v3.4.0、HTTPS、預檢與 `/api/stats/usage` 跨網域 200；Leonard 瀏覽器實見橫額。
- **Evidence disposition:** absorbed into handoff（`## Validation / QC` S256）；遷址決策與 1 月底停用步驟見 `## Open Priorities` 3。
- **Sync:** Project index confirmed（Branch / commit、前端列）；Doc sync registry confirmed；README 版本與網址 confirmed；品牌資料卡已加一行（品牌 repo 未 commit）。
- **Pending:** 通告系統連結；Google Search Console；2027 年 1 月底停用舊網址；首次載入慢；推廣第二步。
- **Risks:** 舊網址的 DNS 快取最多 2 小時，部分用戶短暫見到舊錯誤頁；`x-probe` 不在 CORS 允許標頭；Android 一按安裝未在真機測試；OrderBox 只有 Leonard 改得到。
- **Log maintenance:** 本檔 22 個條目、約 390 行；達 11 條提示，但無實際保存或延續需要，未整理。
- **Opening-message mirror:** regenerated and verified（見收工檢查）。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-23 Session 255 — A18、數學課程闡釋、B 部全部決定、刪除文件標註、品牌頁尾

- **ID:** S255（Opus 5.5；中段 Sonnet 5.5）
- **Summary:** 兩日內合併 PR #128–#142：A18 路由、數學課程闡釋 361 片段入庫、B 部逐項決定並執行（退役 993 片段、兩條註腳、刪除文件標註功能）、Kit 0.4.8、通告網址改 circular.minny.app、QC 零值即通過、頁尾品牌與精簡（v3.3.19）。
- **Changed:** `backend/src/api/searchChannelB.ts`、`backend/src/server.ts`（刪 3 個模組）、`app.html`、`index.html`、`assets/brand/m.svg`、`dev/source/*`（registry、drift、qc_report、release_gate、footnote 清單、題庫）、`dev/vault/`（6 份新抽取）、`dev/ops/WORK_QUEUE.md`、README、CHANGELOG 等；收工：交接、本檔、PROJECT_INDEX、DOC_SYNC_REGISTRY、開場鏡像。
- **Done:**
  - **A18**：原卡做法本機量度無效，改用 `staffing` 問人數條件；生產驗收通過。
  - **入庫／退役**：+361（數學課程闡釋）、−424（B2）、−569（B3）；每次先全欄位備份、預演、讀回。
  - **B 部**：逐項以選擇器問 Leonard 後執行；A8、A12 卡過時已更正。
  - **功能**：刪除文件標註（v3.3.17）；品牌頁尾（v3.3.18）；頁尾精簡（v3.3.19）。
- **QC:** 每個 PR `build-gate` 通過；`route_regression` 96/96；`npm run check`／`build`；`regression:grounded` 50/50、`regression:overlay` 全過；漂移 ERROR 類 0、PHANTOM 0；`check_downstream_sync` `MUST_UPDATE` 0；註腳工具 `to_change=0`；生產驗收（A18、A19、B2、B5/B6 端點 404、頁尾上線）；本機瀏覽器核實前端。
- **Evidence disposition:** 數字與結論吸收入交接 `## Current Baseline` 與 `## Validation / QC` S255；量度檔 `dev/source/eval_runs/2026-11-22_s255_*.json`；本條作近期追溯。
- **Sync:** `DOC_SYNC_REGISTRY` S255 段 `confirmed`；PROJECT_INDEX Branch／commit 已更新。
- **Pending:** 重跑 183 題基線；判官驗收題 A01；特殊學校人數問題合成拒答（記錄）。
- **Risks:** 基線未重跑，S255 改動對整體檢索的影響未量度；其餘不變。
- **Log maintenance:** not_applicable（條目數已達維護提示門檻，本節無需要保存或續做的整理工作）。
- **Opening-message mirror:** 由唯一開場區塊重生並讀回；全文不在本檔重複。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-19 Session 254 — FEATURE_SUBJECT_CHECK 生產開啟、staff_est_sp_sch_pri 入庫

- **ID:** S254（Opus 5.5）
- **Summary:** 開工轉 Draft，起手探針全綠；Leonard 在 Render 開啟 `FEATURE_SUBJECT_CHECK`，經帶合成實查與 `--live` 254 題核實（誤攔 0）；`staff_est_sp_sch_pri` 經預演、備份後入庫 28 片段，「12班小學」3/3 答對；PR #125 合併。
- **Changed:** `dev/source/eval_runs/2026-11-19_s254_subject_live.json`（新）、`dev/source/SUBJECT_CHECK_DESIGN.md`（狀態＋第九節）、`dev/ops/NEXT_UPGRADE.md`、`dev/ops/WORK_QUEUE.md`（B1、A14 結案；新增 A18）、`dev/ops/AUTONOMY_FLOW.md`、`dev/SYSTEM_OVERVIEW.md`、`backend/README.md`、`dev/DOC_SYNC_REGISTRY.md`、`dev/source/source_registry.json`、`stats.json`／`app.html`／`index.html`／`README.md`／`update_log.json`、交接檔、本檔、`PROJECT_INDEX.md`、開場鏡像。
- **Done:**
  - **B1**：首次設定後實查未生效，Leonard 再存後生效；`/health` 不報旗標，只能靠帶合成的實查判斷。`--live` blocked 7／answerable 0／gold 0。
  - **量度準則更正**：183 題 gold 用 `synthesize:false`，量不到本閘。
  - **A14**：28 片段（15,828 → 15,856；來源 315）；S204 錯答未重現，但原因是 `staff_est_pri` 排第 1，不是對象核對。
- **QC:** 起手探針；`--live`；生產實查（攔截 2 條、對照 1 條、「12班小學」3 次、特殊學校 3 種問法）；漂移 ERROR 類 0、PHANTOM 0；`MUST_UPDATE` 0；#125 `build-gate` 通過；合併後線上數字讀回。
- **Evidence disposition:** 數字與結論吸收入交接 `## Current Baseline`、`## Validation / QC` S254 與 `SUBJECT_CHECK_DESIGN.md` 第九節；本條作近期追溯。
- **Sync:** `DOC_SYNC_REGISTRY` S254 段 `confirmed`；PROJECT_INDEX Branch／commit 已更新。
- **Pending:** A18；B 部其餘；A10、A12。
- **Risks:** `staff_est_sp_sch_pri` 錯答風險取決於 `staff_est_pri` 排名（回退方法在 `WORK_QUEUE` A14）；其餘不變。
- **Log maintenance:** not_applicable（條目數已達維護提示門檻，本節無需要保存或續做的整理工作）。
- **Opening-message mirror:** 由唯一開場區塊重生並讀回；全文不在本檔重複。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-18 Session 253 — 183 題新基線、A16 結案（無 2024 年版）、g08 標題更正、§4b 收緊

- **ID:** S253（Opus 5.5）
- **Summary:** 頂層 Kit 經 CLI 確認 0.4.7 已最新；開工轉 Draft，起手探針全綠。重跑 183 題生產基線；做 A16 時發現前提不成立（教育局沒有 2024 年版中文學習領域指引），結案並按 Leonard 批准更正 g08 誤標；按 Leonard 要求把「每項工作開始前提模型與 effort」寫入 §4b。
- **Changed:** `dev/source/eval_runs/2026-11-18_s253_gold_prod_baseline.json`（新）、`dev/ops/AUTONOMY_FLOW.md` §4b、`dev/ops/WORK_QUEUE.md`（A16 結案、B1 門檻、D 部基線）、`dev/ops/NEXT_UPGRADE.md`（基線與門檻 130 → 132）、`dev/ops/decisions/2026-11-17_A13_superseded_editions.md`、`app.html`／`guidelines.json`／`dev/source/source_registry.json`（g08）、交接檔、本檔、`PROJECT_INDEX.md`、開場鏡像。
- **Done:**
  - **基線**：生產、`x-probe`、`synthesize:false`、每題 8 秒；主跑 2 題 `57014`，同一小時單獨重跑後併入。來源層 132／32、片段層 61／103、禁引 8。與 S250 逐題比：移出 2 題（兩層皆 FAIL）、2 題 FAIL → PASS、無 PASS → FAIL、片段層無變。
  - **A16**：教育局課程文件頁（中、英文）只列 2017 年版；`g08` 是其示例頁，「2024」是頁面修訂日期。結案，生產零改動。
  - **g08**：三處標題、簡稱、年份更正（`guidelines.json` 只改該項，`_meta` 不動）；`check_downstream_sync` `MUST_UPDATE` 0。
- **QC:** 起手探針（見交接 `## Validation / QC` S253）；漂移 ERROR 類 0；`git grep` 舊標題 0 處。**未驗證**：g08 新標題未上線（待合併）。
- **Evidence disposition:** 基線數字吸收入交接 `## Current Baseline` 6；A16 結論存 `WORK_QUEUE` A16 備註；本條作近期追溯。
- **Sync:** 下游同步 `confirmed`（g08）；PROJECT_INDEX Branch／commit 已更新。
- **Pending:** B1 決定；B 部其餘；A10、A12。
- **Risks:** 不變（見交接 `## Risks / Blockers`）。
- **Log maintenance:** not_applicable（條目數已達維護提示門檻，但本節無需要保存或續做的整理工作）。
- **Opening-message mirror:** 由唯一開場區塊重生並讀回；全文不在本檔重複。
<!-- ack:log-entry:end -->

<!-- ack:log-entry:start -->

## 2026-11-17 Session 252 — 工作清單大部分完成：自主運作四項、瀏覽清單與庫存對齊、9 份入庫、11 份舊版退役、題庫整理

- **ID:** S252（Claude_20261117；接續 S251 同一對話，模型 Fable 5.2 → Opus 5.5）
- **Summary:** S251 收工時設的定時任務在用量重設後開了 4 個 PR（A1、A2、A4、A7）後因用量上限中斷；主 session 逐個核對後合併。其後按 `dev/ops/WORK_QUEUE.md` 逐張做 A3、A5、A6、A8、A9、A13、A14、A15、A17，並執行 Leonard 批准的 B15、B16。每張卡一個 PR，Leonard 明示後合併（#107–#122）。
- **Changed:** `check_freshness.py`（自動確認）、`qc_report.py`（兩個漂移檢查）、`check_footnote_anchors.py`＋月檢 workflow、`check_registry_drift.py`（`BROWSE_ONLY`／`UNLISTED_BY_DESIGN`）、`wikiRepository.ts`（`/health` 時間）、`searchChannelB.ts`（路由清單增減）、`app.html`（瀏覽清單 182 → 241、兩則示範問答）、`backend/README.md`、`source_registry.json`、9 份 vault 抽取檔、題庫五個檔、`gold_deprecated_s252.json`、`dev/source/gold_baselines/`、`url_overrides.json`、`footnote_anchors.json`、兩份決定表（`dev/ops/decisions/`）、playbook、`WORK_QUEUE.md`、公開數字、`update_log.json`。
- **Done:**
  - **生產寫入**（皆 Leonard 批准、先備份）：入庫 9 份 238 片段；退役 11 份 1,494 片段（備份 `dev/init_backup/20261117_190642_UTC/`）；1 條註腳 `url`（備份 `20261117_090130_UTC`）。庫存 17,084 → 15,828、來源 316 → 314。
  - **核實**：每份入庫／退役讀回數目；部署後線上抽查；定時任務的 4 個 PR 逐個重跑自測、建置、實地抽查並依次試合併。
  - **決定與理由**：`staff_est_sp_sch_pri` Leonard 批准入庫，但 S204 曾因它令「12班小學有幾多個學位教師」答錯而撤出，恢復條件是先開 B1，故暫緩並向 Leonard 說明；`mce_framework_2008` 讀 2026 架構原文確認被「更新」後才退役；A13 分類工具給不出分類（停止條件），改為人手配對新舊版、以退役代替前端標籤。
  - **題庫**：185 → 183（改標 9、移出 2）；驗證器 183／183。生產上改標題目中 3 題未取回答案文件，屬檢索問題，沒有為遷就而加替代來源。
- **QC:** 見交接 `## Validation / QC` S252。**未驗證**：S252 後未重跑 183 題全量基線。
- **Lessons（monitoring）:** (1) 下游同步檢查在退役時會把舊版標題與新版瀏覽條目比對，報 MUST_UPDATE 屬誤報。(2) 未套用的連結覆寫不可先放進 `url_overrides.json`，否則每日漂移檢查會當成「被蓋回」。(3) 題庫分檔與合併檔會漂移：改題庫後要同步所有分檔。
- **Closeout:** `closeout-status` 為最終讀回；開場鏡像由唯一開場區塊重生；開場訊息全文不在本檔重複。
- **Pending:** 新基線（183 題）；B 部決定；A16；A10、A12。
- **Next:** ① 重跑 183 題全量新基線 ② B1 決定 ③ A16。

## 2026-11-16 Session 251 — 10 條註腳按原文更正、註腳更正工具、無最強模型時的運作規則、工作清單

- **ID:** S251（Claude_20261116_S251）
- **Summary:** 覆核 S250 審核找出的 10 條註腳，全部確有問題，經 Leonard 批准後按原文更正並寫入生產。Leonard 中途告知 Fable 5.2 用量將盡、之後不會有，要求準備好系統自主運作；遂把更正做成可重複使用的工具，新增「沒有最強模型時」的運作規則，並把所有待辦一次過寫成工作清單供之後的模型照做。
- **Changed:** PR #102（`f00258c`）：`dev/apply_footnote_corrections.py`、`dev/source/footnote_corrections.json`、`dev/source/url_overrides.json`、五個註腳入庫腳本／staging 的文字、`dev/ops/AUTONOMY_FLOW.md` §4a、三份 playbook、`DOC_SYNC_CHECKLIST.md`、`PROJECT_INDEX.md`、`update_log.json`、交接檔。收工 PR（`s251-work-queue`）：`dev/ops/WORK_QUEUE.md`、交接檔、本檔、`PROJECT_INDEX.md`、`AUTONOMY_FLOW.md`、開場鏡像。
- **Done:**
  - **覆核**：逐份下載原文逐條讀；與審核報告兩處出入（`trg_freeze_ceiling` 的三部與上限在附件 III 確實存在；`procurement_thresholds` 的批核人員與招標寫法亦錯）。
  - **寫入**：10 條 `text`／`hash`／`embedding`、2 條 `url`；皆先備份、逐條讀回；`--check` 與 dry-run `to_change=0`。
  - **線上驗證**：8 條查詢回傳新文字或新連結（寫入前同查詢回傳舊文字）。
  - **工具與規則**：更正清單為權威、工具冪等；`AUTONOMY_FLOW.md` §4a 規定語意改寫、檢索改動、刪除範圍交 Leonard。
  - **工作清單**：A 可直接做 13 張卡、B 待 Leonard 決定 12 項（附建議）、C 等觸發、D 不要做（PR #103；A12、A13 隨下一步提升計劃補入）。
  - **下一步提升計劃**：`dev/ops/NEXT_UPGRADE.md`——三類不合格題的拆解、五個階段、建議出貨門檻、放棄條件（設計文件，未實作、門檻未經確認）。
  - **Kit 升級**：0.4.3 → 0.4.7（官方 CLI，PR #105）；先刪去本檔內一份開場訊息全文才通過遷移驗收。
  - **模型與 effort 建議**：`AUTONOMY_FLOW.md` §4b，agent 開工主動提 Leonard（PR #106）。
  - **定時續做**：一次性任務 2026-11-17 02:56 本機時間；範圍限於改檔、commit、push、開 PR。
- **Closeout:** `closeout-status` `complete`；開場鏡像由唯一開場區塊重生並經該檢查讀回；舊條目按 §4a 歸檔至 `dev/archive/SESSION_LOG_2026_Q4.md`。
- **Pending:** `dev/ops/WORK_QUEUE.md` 全部（卡內工作未實作）；收工 PR（`s251-closeout`）待 Leonard 指示合併。
- **Next:** ① WORK_QUEUE A1（兩個漂移檢查接入每日質素檢查）② A2（註腳出處每月機械核對）③ B 部請 Leonard 逐項決定。
- **Risks:** 之後由較弱模型執行，判斷類工作容易出錯——以工作卡的驗收與停止條件約束；`/health` 的 `footnote_loaded_at` 不隨背景重讀更新（未查成因）；工作卡 A3、A5 所指的既有做法未經逐行核實。
- **Lesson（monitoring）**：內容更正若只靠一次性腳本，入庫腳本重跑就會被蓋回；更正應以清單為權威並有漂移檢查。

- **Opening message:** 不在本檔重複；唯一權威在 `dev/SESSION_HANDOFF.md` 的 `## Next Session Opening Message`，鏡像為 `START_NEXT_SESSION_PROMPT.txt`（Kit 規定不得保留第三份完整副本）。
