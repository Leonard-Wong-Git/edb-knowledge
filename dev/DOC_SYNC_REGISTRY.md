# Doc Sync Registry

Purpose: map change types to documents and checks. Keep this as rows, not long prose.

## Status Vocabulary

Use: `confirmed`, `unverified`, `pending`, `blocked`, `not_applicable`.

| Change type | Also check/update | Verification |
|---|---|---|
| New file or directory | `dev/PROJECT_INDEX.md` Directory Map | path listed |
| Generated Markdown or durable artifact | `dev/PROJECT_INDEX.md` Directory Map / Fact Base / Entry Points, and this registry when future updates need sync | artifact classified as indexed / synced / temporary / one-time evidence; duplicate source-of-truth risk checked |
| Stack or command change | `dev/PROJECT_INDEX.md` Stack / Entry Points | command verified or marked unverified |
| Public behavior change | README, public docs, changelog | docs mention current behavior |
| API or SDK behavior change | API docs, examples, tests | tests or documented reason |
| Runbook change | runbook path in `PROJECT_INDEX.md` | procedure still executable |
| Governance rule change | relevant pack/core, registry, README if public-facing | complexity budget checked |
| Closeout/startup contract change | `AGENTS.md`, `dev/SESSION_HANDOFF.md`, `dev/SESSION_LOG.md`, `dev/PROJECT_INDEX.md`, README quick usage | opening message schema + workspace identity present |
| Workspace identity change | `dev/SESSION_HANDOFF.md`, `dev/PROJECT_INDEX.md` | root/branch/commit/status recorded or marked unverified |
| Release | release notes, README version, changelog | release pack checklist |
| 入庫「EDB 指引」類文件（課程框架／指引／手冊／常見問題／單張／配套通告；人手入庫與 Option A 自動入庫皆適用；Leonard S241 定） | `app.html` `GUIDELINES_REGISTRY` 加一條（`id` 用 `source_id`；`category`／`sub_category`／`also_in`／`level`／`year`；新 `sub_category` 同時加入 `SUB_CAT_LABELS` 與 `SUB_CAT_SEQ`）；README 指引數目四處（第 27、31、112 行及第 117 行註腳歷史）；`guidelines.json` 屬凍結合約，不跟加。Option A executor 不會自動加入：核對自動入庫結果的同一 session 內補加 | 收工或宣布入庫完成前：瀏覽器 `window.GUIDELINES_REGISTRY` 含新 id、無重複 id、總數與 README 一致；書庫分頁能見新條目 |
| 任何入庫、換版或退役（人手或 Option A；Leonard S243 定） | `dev/knowledge/channel_a_option2_queue.json`：按其 `_meta.rules` 第 2 條，以新來源片段檢索候選段落，逐條交 Jev（`dev/source/jev/channel_a_match_gate.json`）判斷並按機率分流：高信心有出處自動移入 `resolved`、高信心矛盾移入 `dropped`、其餘交人手；`facts_remaining` 同步更新 | 清單只減不增；`backend/src/api/searchChannelB.ts` `retiredMirrorFilter` 仍停用全部 `approved_fact`；清單清空或餘項皆已判定時，匯出備份後經 Leonard 批准才刪 Supabase 的 109 行 |

## Registry Rule

If a change has no matching row, add a row before closeout or record why no durable sync rule is needed. At closeout, record sync status for every row touched by the session.

## Session Sync Status

Recorded at closeout per the Registry Rule above. Newest first.

### 2026-12-01 — S259（數學課程文件 2026 年 11 月版 ＋ 科學證書清單 重新入庫）

| Row | 狀態 | 備註 |
|---|---|---|
| 來源換版／重新入庫（下游） | `confirmed` | 11 個來源：registry `url_primary`、vault 檔頭、`app.html` 指引文件庫連結與標題、`guidelines.json` 5 項（`_meta` 不動）、`update_log.json`；`check_downstream_sync` MUST_UPDATE 0 |
| 公開片段數 | `confirmed` | `live_display_sync` 15,224 → 15,290（`stats.json`、`app.html`、`index.html`、README） |
| Supabase 寫入 | `confirmed` | 刪 702 寫 768、750 列 `title`；寫前備份（本機 `dev/init_backup/`）；讀回相符 |
| Freshness 基線 | `confirmed` | 13 個來源 `--ack` |
| 工具改動 | `confirmed` | `check_downstream_sync.py` 缺 `checklists_bundle.json` 時當空 |
| Public behavior change | `not_applicable` | 無功能或版本改動，只有資料與標題 |
| Workspace identity change | `confirmed` | Branch / commit 已更新 |

### 2026-11-30 — S258（overlay 指紋式重讀 ＋ 通告系統連結 ＋ minny.app 作品上架）

| Row | 狀態 | 備註 |
|---|---|---|
| 後端程式改動 | `confirmed` | #155：`backend/README.md` 的 `OVERLAY_CACHE_TTL_MINUTES` 說明、`CODEBASE_CONTEXT.md` 維護紀錄；`regression:overlay` 已在 build-gate；部署後 `/health` `87f7b54` 讀回；指紋讀取未在線上見證 |
| Public behavior change | `not_applicable` | 本 repo 前端零改動 |
| 網址改動（下游） | `confirmed` | 通告系統 `edb-dashboard.html` 按鈕、README 改 `policychecker.minny.app`（該項目 v3.1.5，線上讀回）；本 repo 已再無指向通告系統的舊連結待改 |
| 品牌 | `confirmed` | 品牌 repo `works.json`、CHANGELOG `2026-11-29.1`、《品牌資料卡》（已 push）；分享頁線上逐欄核實。本 repo `brand/BRAND.md` 已知品牌版本未改（待 Leonard 下節標為已閱） |
| Workspace identity change | `confirmed` | Branch / commit 已更新 |
| Supabase／旗標／DDL | `not_applicable` | 零寫入；只做 `edge_logs` 與 `execute_sql` 唯讀量度 |
| `dev/SESSION_LOG.md` 歸檔 | `confirmed` | §4a `--apply`：12 條移入 `dev/archive/SESSION_LOG_2026_Q4.md`，總數 264 守恆 |

### 2026-11-24 — S257（介面修正 ＋ 發佈時預先編譯 ＋ Supabase 流量減量）

| Row | 狀態 | 備註 |
|---|---|---|
| Public behavior change | `confirmed` | v3.4.1–v3.4.3：README 版本標章、頁尾、發佈說明；CHANGELOG 三節；線上讀回 3.4.3 |
| Stack or command change | `confirmed` | `dev/build_site.mjs`、`deploy_site.yml` 登記於 `PROJECT_INDEX.md`；`CODEBASE_CONTEXT.md` Hosting 與維護紀錄 |
| New file or directory | `confirmed` | 上述兩檔已登記 |
| Monitoring / CI workflow change | `confirmed` | `qc_report.yml`（Issue 事件只更新清單）、`deploy_site.yml`（失敗通知）；`health-probe.md` 版本讀法；新流程在 GitHub 的首次運行未見證 |
| Workspace identity change | `confirmed` | Branch / commit 已更新；Pages 來源改為 GitHub Actions |
| Supabase／旗標／DDL | `not_applicable` | 零寫入；一月重建索引待 Leonard 明示 |

### 2026-11-19 — S254（`FEATURE_SUBJECT_CHECK` 生產開啟與量度）

| Row | 狀態 | 備註 |
|---|---|---|
| 旗標生產狀態改變（Render 環境變數） | `confirmed` | Leonard 設 `=1`；生產帶合成實查 3 條核實生效；`backend/README.md` 旗標表、`dev/SYSTEM_OVERVIEW.md`、`dev/ops/AUTONOMY_FLOW.md`、`NEXT_UPGRADE.md`、`WORK_QUEUE.md` B1、`SUBJECT_CHECK_DESIGN.md` 狀態行＋第九節已同步；碼內預設仍關（`.env.example`、`CODEBASE_CONTEXT.md`、`PROJECT_INDEX.md` 寫「預設關閉」仍正確，不改） |
| 量度紀錄 | `confirmed` | `dev/source/eval_runs/2026-11-19_s254_subject_live.json`（summary 在 `_meta`，QC `is_gold_eval` 會略過，不影響 `EVAL_LATEST`） |
| 入庫（Supabase 寫入） | `confirmed` | `staff_est_sp_sch_pri` +28（Leonard 批准；入庫前 0 列已備份）；`live_display_sync` 15,828→15,856（stats.json／app.html／index.html／README）、`live_sources_sync` 314→315、README 來源數人手改；`update_log.json` 一條；registry `held_back`→`verified`；漂移 ERROR 類 0、PHANTOM 0；`check_downstream_sync` `MUST_UPDATE` 0；`WORK_QUEUE` A14 結案、新增 A18 |
| `backend/src`／版本號 | `not_applicable` | 零程式碼、零部署；版本不變 |

### 2026-11-16 — S250（科目指引新路由 ＋ UNROUTED 檢查 ＋ 自動運作流程 ＋ 註腳審核）

| Row | 狀態 | 備註 |
|---|---|---|
| 檢索路由改動（`SOURCE_SETS`／`TOPIC_KEYWORDS`） | `confirmed` | PR #100；線上 185 題前後逐題相同；`route_regression` 90/90；`CODEBASE_CONTEXT.md` 維護紀錄 |
| Monitoring / CI workflow change（第 37 列） | `confirmed` | `check_registry_drift` `UNROUTED`、`qc_report` `REGISTRY_UNROUTED`；兩者自測通過；其餘監察的開閂邏輯不受影響 |
| 新增監察或 playbook（S250 新列） | `confirmed` | `DOC_SYNC_CHECKLIST.md` 新增一列；`dev/ops/AUTONOMY_FLOW.md`＋六份 playbook；`PROJECT_INDEX.md` 登記；`RULE_PACKS.md` 加專案列（官方列未動） |
| 治理規則／規則路由 | `confirmed` | 只在 `RULE_PACKS.md` 表尾加一列專案列，指向專案參考；官方 pack 內文未動 |
| Supabase／公開數字／README／CHANGELOG／版本號 | `not_applicable` | 零生產資料寫入，版本不變 |
| 註腳網址覆寫（S249 列） | `confirmed` | 28 條頁碼更正加入 `url_overrides.json`（共 78 條）並寫入；dry-run `to_change=0`；備份 `dev/init_backup/20261116_215416_UTC/` |
| 註腳內容更正 | `pending` | 9 條內容不符未覆核、未寫入（見交接 `## Open Priorities`） |
| 共用 Playbook | `pending` | 可留底的經驗（「在庫但不在路由清單」「大清單擠走原有結果」）未交提案，留待下節判斷是否夠穩定 |

### 2026-11-16 — S249（Freshness 出口與清零 ＋ 重新入庫 ＋ 頁碼覆寫 ＋ 後端快取重讀）

| Row | 狀態 | 備註 |
|---|---|---|
| Monitoring / CI workflow change（`DOC_SYNC_CHECKLIST` 第 37 列） | `confirmed` | `FRESHNESS_GUIDE.md`（HTML 指紋、`--ack`、`--seed-missing`、自動關閉）、`CODEBASE_CONTEXT.md`、`PROJECT_INDEX.md`；`--self-test`、YAML parse、全量 dry-run；其餘監察的開閂邏輯已核（served-url／discovery 早有出口） |
| 來源換版／重新入庫（下游同步） | `confirmed` | 八個來源；`check_downstream_sync` `MUST_UPDATE` 0；`update_log.json` 六條；display-sync 17,084 線上讀回；`--ack` 八項 |
| Supabase 寫入／刪除前備份 | `confirmed` | 本機 `dev/init_backup/20261116_083026_UTC`、`_084245_UTC`、`_084344_UTC`、`_084506_UTC`（gitignored） |
| 註腳網址覆寫（S249 新列） | `confirmed` | `DOC_SYNC_CHECKLIST.md` 新增一列；`apply_url_overrides.py` dry-run `to_change=0`；`PAGE_ANCHORED` 基準 51 → 1 |
| 後端程式改動 | `confirmed` | PR #98；`CODEBASE_CONTEXT.md` 維護紀錄、`PROJECT_INDEX.md` 指令列；build-gate 加 `regression:overlay`；部署後線上實測 |
| README／CHANGELOG／版本號 | `not_applicable` | 平台版本不變（3.3.16）；README 只有 display-sync 改片段數 |
| 新治理文件 `dev/SYSTEM_OVERVIEW.md` | `confirmed` | 已登記於 `PROJECT_INDEX.md`；`INIT.md` 鏡像規則沿用 Backlog ⑦ 的 blocked 判斷，不執行 |
| 共用 Playbook | `not_applicable` | 本節未開卡；可留底的經驗（「只入不出的監察清單」已有卡）未另交提案 |

### 2026-11-15 — S248（交接檔瘦身 ＋ QC 惡化通知 ＋ PAGE_ANCHORED 定義修正；收工 2026-11-16 補完）

| Row | 狀態 | 備註 |
|---|---|---|
| 交接檔／歷史歸檔 | `confirmed` | PR #92；移走章節一字不改存於 `dev/archive/SESSION_HANDOFF_HISTORY_2026-11-15.md`，詳情在 `dev/SESSION_STATE_DETAIL.md` |
| 監察 workflow／通知 | `confirmed` | PR #93；`qc-regression` Issue 經真實運行驗證（Issue #94，Leonard 確認收到電郵） |
| QC 檢查定義／基準 | `confirmed` | PR #95；`PAGE_ANCHORED` 基準 179 → 51，線上實測 51 |
| Supabase／公開數字／README／CHANGELOG | `not_applicable` | 本節零人手生產改動，版本不變（#91 自動入庫由 executor 自行同步） |
| 各 PR 內的逐列同步 | `unverified` | S248 因用量上限中斷，補收工時未逐列重核三個 PR 觸及的 registry 列；三個 PR 的 CI 均通過 |

### 2026-11-09 — S247（清理 init_backup 舊版 wiki_index 備份 ＋ 保留規則）

| Row | 狀態 | 備註 |
|---|---|---|
| 治理規則（project supplement） | `confirmed` | `dev/rules/safety.md` 官方內文之後加 `## Project Rules` 一條；官方內文位元組不變（SHA-256 前綴 `5a1598ae…`） |
| 本機備份刪除 | `confirmed` | 26 份 `wiki_index.json` 備份，Leonard 批准；保留 `20261101_195458_UTC`；gitignored，不涉 git／Supabase |
| Supabase／公開數字／README／CHANGELOG | `not_applicable` | 零生產改動，版本不變 |

### 2026-11-08 — S246（Option 2 清單清空 ＋ 刪除 109 行 approved_fact）

| Row | 狀態 | 備註 |
|---|---|---|
| Supabase 刪除 | `confirmed` | −109 `role_facts_*`，Leonard「批准刪除」；先全欄位備份（`dev/init_backup/20261108_122028_UTC/`）；刪除 `id` 與備份相同；回退＝由備份重新匯入 |
| 公開片段數 display-sync | `confirmed` | `live_display_sync` 17,183 → 17,074：`stats.json` 1、`app.html` 3、`index.html` 3、`README.md` 4；合併後線上讀回 |
| 公開來源數 | `not_applicable` | 315 不變（`live_sources_count` 本來已扣 `role_facts_*`） |
| 更新日誌 | `not_applicable` | 刪除的不是教育局文件，亦已不在搜尋結果出現，不寫 `update_log.json` |
| README／CHANGELOG | `confirmed` | README 第 95 行補記清空與刪除；CHANGELOG 新增「舊事實清單清空」一節，版本不變 |
| 任何入庫 → Option 2 清單 | `not_applicable` | 清單已清空（0 條），規則第 1 條「只減不增」，此後入庫毋須再比對 |
| 來源登記 | `not_applicable` | footnote 來源按設計不登記（`check_registry_drift.py` `BY_DESIGN_KINDS`）；UNMANAGED 實測 0 |

### 2026-11-05 — S245（Option 2 第二輪 ＋ 1 條 curated footnote）

| Row | 狀態 | 備註 |
|---|---|---|
| Supabase 寫入 | `confirmed` | +1 footnote_curated（176 → 177），Leonard「Approve ingest」；INSPECT before／after；回退＝刪 `footnote_fn_byod_edb_support` |
| Footnote cache reload | `confirmed` | 線上 `/health` `cache_b.footnote` 177（毋須重啟） |
| 公開片段數 display-sync | `confirmed` | `live_display_sync` 17,182 → 17,183：`stats.json` 1、`app.html` 3、`index.html` 3、`README.md` 4 |
| 公開來源數 | `confirmed` | `live_sources_sync` 313 → 315（三檔各 1）＋ `README.md` 三處人手改 |
| 更新日誌 | `confirmed` | `update_log.json` 2026-11-05 一條（人手入庫） |
| 任何入庫 → Option 2 清單 | `confirmed` | 新 footnote 對應的 BYOD 事實已記入 `resolved` |
| New file | `confirmed` | `dev/ingest_s245_option2_byod_footnote.py` 已登記 `dev/PROJECT_INDEX.md` |
| 來源登記 | `pending` | `edb_byod_page`（及 S244 的 `edbc29_2024_teacher_training`）未登記 `source_registry.json`（UNMANAGED，非阻塞），待 Leonard 決定 |
| 入庫「EDB 指引」類文件 | `not_applicable` | footnote 覆蓋，非新增指引文件 |
| `check_downstream_sync` | `not_applicable` | 無來源換版、改網址或退役 |

### 2026-11-05 — S244（Option 2 第一輪 ＋ 3 條 curated footnote）

| Row | 狀態 | 備註 |
|---|---|---|
| Supabase 寫入 | `confirmed` | +3 footnote_curated（173 → 176），Leonard「全部批准」＋「入庫 3條，再commit 入 supabase」；INSPECT before／after；回退＝刪三個 id |
| Footnote cache reload | `confirmed` | 線上 `/health` `cache_b.footnote` 176 |
| 公開片段數 display-sync | `confirmed` | `live_display_sync` 17,179 → 17,182：`stats.json` 1、`app.html` 3、`index.html` 3、`README.md` 4 |
| 更新日誌 | `confirmed` | `update_log.json` 2026-11-05 一條（人手入庫） |
| 任何入庫 → Option 2 清單 | `confirmed` | 本節就是 Option 2 第一輪；三條新 footnote 所對應的事實已記入 `resolved` |
| New file | `confirmed` | `dev/source/channel_a_jev_round.py`、`dev/ingest_s244_option2_footnotes.py` 已登記 `dev/PROJECT_INDEX.md` |
| 來源登記 | `pending` | 新 source_id `edbc29_2024_teacher_training` 未登記 `source_registry.json`（UNMANAGED，非阻塞），待 Leonard 決定 |
| 入庫「EDB 指引」類文件 | `not_applicable` | 三條皆為 footnote 覆蓋，非新增指引文件 |
| `check_downstream_sync` | `not_applicable` | 無來源換版、改網址或退役 |

### 2026-11-03 — S243（#78 入庫 ＋ Channel A 退役 ＋ 文件標註收起 ＋ 刪範本與休眠頁）

| Row | 狀態 | 備註 |
|---|---|---|
| 入庫「EDB 指引」類文件 | `confirmed` | `GUIDELINES_REGISTRY` 加 `moi_3rd_cycle_policy_2021`（兩份第三周期函件標題加日期）；README 指引數目 182；更新日誌一條 |
| Supabase 寫入 | `confirmed` | +9，Leonard「批准入庫」；生產 17,179／313；109 條 `approved_fact` 只停服未刪 |
| 公開片段數 display-sync | `confirmed` | 17,170 → 17,179、來源 313；S243 起目標改為 `stats.json`、`app.html`、`index.html`、`README.md`（`knowledge.json`／`role_facts.json`／`K1_API_SPEC.md` 移除） |
| 任何入庫、換版或退役 → Option 2 清單（S243 新增列） | `confirmed` | 規則在清單 `_meta.rules`，改用 Jev 判斷閘；本節入庫在規則建立前，未跑對照（`pending`，併入下一步 Option 2 第一輪） |
| 凍結對外契約值改動 | `confirmed` | `knowledge.json` 刪除（Leonard 確認下游不用）；QC `FREEZE_CONTRACT` 只核 `guidelines.json`；`DOC_SYNC_CHECKLIST` 列已改 |
| Tab withdraw / restore | `confirmed` | 文件標註收起（開關＋文案逐處改；按鈕原未受開關控制，#82 補上）；範本下載刪除（非收起，開關已移除） |
| 檢索路由 | `confirmed` | `SOURCE_SETS.moi` 加新函件、「化時為科」觸發詞；26 個 `role_facts_*` 由來源組移除；`route_regression` 76/76＋2 斷言 |
| Product version | `confirmed` | v3.3.11 → v3.3.16（每個前端 PR 一次），README 標章、CHANGELOG、快取字串 |
| Deploy | `confirmed` | Render `8527cfc`、`20fd4a4`，`/health` 實測；#81–#84 不改 `backend/` |
| `CODEBASE_CONTEXT.md`／`PROJECT_MASTER_SPEC.md`／`K1_API_SPEC.md`／`backend/README.md` | `confirmed` | 退役項標註或改寫；`K1_KNOWLEDGE_INTERFACE_SPEC.md` 刪除 |
| `PROJECT_DECISIONS.md` | `not_applicable` | 去留由 Leonard 逐項拍板，理由已記於 CHANGELOG 與交接，無多選架構取捨待記 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state、`PROJECT_INDEX` Branch / commit 列 |

### 2026-11-02 — S242（封面核對三份換版／退役 ＋ `blnst` 路由 ＋ QC 撞車）

| Row | 狀態 | 備註 |
|---|---|---|
| 入庫「EDB 指引」類文件 | `confirmed` | `GUIDELINES_REGISTRY` 加 `blnst_faq_2026`、`sdp_guide`、`sdp_guide_dss`，iit 改標題；README 指引數目四處 181；`edbcm170_2026_blnst` 屬通函，不入指引書庫 |
| Supabase 寫入 | `confirmed` | −10 +40，Leonard「全部批准」；舊資料連向量備份 `dev/init_backup/20261101_195421_UTC/`；生產 17,170／312 |
| 公開片段數 display-sync | `confirmed` | `live_display_sync`／`live_sources_sync`：17,153 → 17,170、來源 312；`check_downstream_sync` MUST_UPDATE 0 |
| `source_registry.json` ／ 封面基線 | `confirmed` | 退役 1、新增 3、換版 2；`title_baseline.json` 6 列更新；`check_source_titles` 6/6 ok |
| 更新日誌 | `confirmed` | `update_log.json` 2026-11-01 一條（人手入庫須補，見記憶規則） |
| 清單資料 | `confirmed` | 三個範疇 27 條條文改指新片段；`checklists_bundle.json` 已重產 |
| 檢索路由（`SOURCE_SETS`／`TOPIC_KEYWORDS`／`QUERY_EXPANSIONS`） | `confirmed` | #73 三個路由集合、#74 新 `blnst`；`route_regression` 79 PASS、`route_blast_radius` 1/185（預期） |
| 監察／狀態頁 | `confirmed` | `qc_report.yml` checkout `ref: main` ＋ rebase `-X theirs`；手動觸發一次 success；並發情況 `unverified` |
| Deploy | `confirmed` | Render `aeb6cb7`、`3ef9ab6`，`/health` 實測；#75 不改 `backend/` |
| `CODEBASE_CONTEXT.md`／`PROJECT_DECISIONS.md` | `not_applicable` | 無技術棧、指令或取捨改動（拆路由沿用 S204／S227 前例） |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對相等 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state、`PROJECT_INDEX` Branch / commit 列 |

### 2026-10-23 — S240（npm 依賴漏洞修補）

| Row | 狀態 | 備註 |
|---|---|---|
| 依賴版本 | `confirmed` | PR #55 只改 lock 檔與 checklists 的 nanoid；`npm audit` 兩處皆 0；本機 check／build／兩組回歸過 |
| Deploy | `confirmed` | 合併後 Render 部署 `77de1dd`，`/health` 實測 |
| Agent Handoff Kit 版本 | `pending` | 已出 v0.4.4，`@latest` doctor 報 project shortcuts 失敗；本節收工以 `@0.4.3` 讀回 complete；升級待 Leonard 授權 |
| Render Node 版本 | `unverified` | `.node-version` 為 22；部署所用小版本 `/health` 不報 |
| `CODEBASE_CONTEXT.md`／`PROJECT_DECISIONS.md` | `not_applicable` | 無技術棧、指令或取捨改動 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對相等 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state、`PROJECT_INDEX` Branch / commit 列 |

### 2026-10-21 — S239（查詢交替合併 ＋ 狀態頁按改動重產 ＋ OpenAI 模型遷移）

| Row | 狀態 | 備註 |
|---|---|---|
| 查詢展開／檢索旗標 | `confirmed` | `FEATURE_QUERY_FUSION` 預設關；185 題兩層 before→after 與答案層判官已跑；`backend/README.md`、`.env.example`、`CODEBASE_CONTEXT.md` 記結論「不出貨」；S241 `FEATURE_CIRCULAR_NUMBER_LOOKUP` 預設關，本機 88 條 before→after、185 題零觸發已量，四處（`backend/README.md`、`.env.example`、`CODEBASE_CONTEXT.md`、`PROJECT_INDEX.md`）已記；Render 未啟用 |
| 答案層評分 | `confirmed` | 門檻 8 跑前已定未改；校準 5/7、位置偏誤 0/0；須人手覆核題剔出並另報穩健性 |
| 監察／狀態頁 | `confirmed` | `qc_report.yml` 觸發改動、頁面比對邏輯、看門狗 skipped；測試與紅測已跑（S209 紀律：只改 qc_report，其餘監察觸發不受影響） |
| 外部服務（OpenAI） | `confirmed` | 停用與候選價錢寫入 `CODEBASE_CONTEXT.md` OpenAI 段，Doc-reviewed 2026-10-18、Test-verified 2026-10-21 |
| 模型預設與環境變數 | `confirmed` | `env.ts`、`.env.example`、`backend/README.md`、`DEPLOY_CHANNEL_B.md`、`README.md` 同步；`judge_acceptance.py` 加 `JUDGE_REASONING_EFFORT` |
| Render 環境變數 | `pending` | PR #53 合併後由 Leonard 刪除或改 `OPENAI_MODEL`（次序：先合併後改） |
| Deploy | `pending` | PR #53 改 `backend/`，合併後 Render 自動部署；未合併 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對相等 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state、`PROJECT_INDEX` Branch / commit 列 |
| 離線工具模型（`_s227_rubricJudge.ts` `gpt-4.1`、`ocr_extract.py` `gpt-4o`） | `done` | S241 完成選型，兩者已脫離 2027-01-14 停用型號：`ocr_extract.py` 預設 `gpt-6-luna`＋`none`（實測達標）；`_s227_rubricJudge.ts` 預設 `gpt-6-luna`＋`low`，並不再借用線上相關性判官設定（Leonard 定案，明知校準 5/7 一致但有 1 項位置偏誤、未達「偏誤須 0」門檻；偏誤項會記為 INCONSISTENT 而不出勝方）。校準 artifact `dev/source/eval_runs/2026-10-29_s241cal_*` |

### 2026-10-13 — S238（監察通知修正 ＋ 來源更新 ＋ 失效連結修復）

| Row | 狀態 | 備註 |
|---|---|---|
| 監察 issue 開閂／通知邏輯 | `confirmed` | 五個偵測型監察全部改用 `notify_new_items.js`（S209 紀律：改一個要順手查其餘）；live_probe／看門狗／build gate 原已 @mention 且以開新 issue 示警，不改 |
| Freshness／入庫流程文件 | `confirmed` | `FRESHNESS_GUIDE.md` 更正「GitHub emails the operator」並寫明新監察必須用 helper |
| Supabase 寫入 | `confirmed` | 替換、網址更新、退役皆經 Leonard 明示批准；舊資料（含向量）本機備份；生產總數 16,990 |
| 公開片段數 display-sync | `confirmed` | `live_display_sync` 七個鏡像檔 17,021 → 16,990 |
| `source_registry.json` | `confirmed` | 網址、標題、`edbcm099_2026` deprecated；`check_registry_drift` 0／0／0；封面核對 11/11 |
| 清單資料連結 | `confirmed` | `checklists_bundle.json` 與 `dev/checklists/**` 舊網址已換；**舊津貼名稱與「30天」字眼未改**（待 Leonard，見交接 Open Priorities ③） |
| Deploy | `not_applicable` | 不改 `backend/`；PR #48 合併後不會重新部署 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對相等 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state、`PROJECT_INDEX` Branch / commit 列 |
| `EDBC_9_2019_E` 退役 | `blocked` | Leonard 已批准；auto mode 分類器擋下刪除與備份，未重試 |
| 指引文件庫（`app.html`＋`guidelines.json`） | `confirmed` | 第二次收工：170 條連結全測，修 `g26`／`g28`／`g19`；行政手冊移「行政」；兩處同步，`_meta` 不變 |
| 更新日誌 | `confirmed` | 只留最新 6 條（Leonard 定案；`UPDATE_LOG_KEEP=6`） |
| 下游同步規則 | `confirmed` | `DOC_SYNC_CHECKLIST.md` 新 row、`FRESHNESS_GUIDE.md`、`PROJECT_INDEX.md`；工具 `check_downstream_sync.py` |
| 清單條文與頁碼 | `pending` | Jev 判 8 條必須更新、49 處頁碼移位；Leonard 指示下一節處理 |
| Playbook | `not_applicable` | 本節未開卡 |

### 2026-10-11 — S237（OpenAI 舊模型停用核對 ＋ 合成模型碼內預設對齊 gpt-4o-mini）

| Row | 狀態 | 備註 |
|---|---|---|
| External API / service change | `confirmed` | 模型名稱改動（`env.ts` 預設、四個離線腳本）；`CODEBASE_CONTEXT.md` 第 64、184 行與 AI Maintenance Log 已更新；API 端點、參數、回應路徑不變，故 External Services block 毋須改 |
| `backend/src` LLM 呼叫、旗標、判官閘或護欄改動 | `confirmed` | 只改後備預設常數與註解；生產 `OPENAI_MODEL` 已設 `gpt-4o-mini`，行為不變；判官與提示零改動 |
| Grounded synthesis／feature flags 文件 | `confirmed` | `.env.example`、`README.md`、`backend/README.md`、`DEPLOY_CHANNEL_B.md`、`PROJECT_MASTER_SPEC.md` 同步；`judge_acceptance.py`、`JUDGE_PROMPT_FINDINGS.md` 加現況註、S199 原文保留 |
| Deploy | `confirmed` | PR #46 合併（`a344504`）約 60 秒後 `/health` 換新、`cache_b` 181／306；線上合成實測正常。收工 PR `s237/closeout` 不改 `backend/` |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state 與 `PROJECT_INDEX` Branch / commit 列已更新 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對相等 |
| 外部模型批次 | `not_applicable` | 只有合併後驗收 1 次線上搜尋（帶 `x-probe`） |
| Supabase 寫入／DDL | `not_applicable` | 零寫入、零查詢 |
| Product version / release milestone change | `not_applicable` | 平台仍 v3.3.10；用戶不可見 |
| Playbook | `not_applicable` | 本節未 grep 全表、未開任何卡 |

### 2026-10-07 — S236（路線乙 v1 實作（旗標關閉）＋ Kit v0.4.3 ＋ here.now 舊鏡像刪除）

| Row | 狀態 | 備註 |
|---|---|---|
| Synthesis 前置閘改動 | `confirmed` | 新閘 `FEATURE_SUBJECT_CHECK`（預設關閉）。該 row 已加對象核對的四項驗收；`--self-test`、`--parity`（差異 0）、`--live`（應答誤攔 0）、`--smoke` 全部完成，證據入 `SUBJECT_CHECK_DESIGN.md` 第八節 |
| `backend/src` LLM 呼叫、旗標、判官閘或護欄改動 | `confirmed` | `dev/AUDIT.md` 1.2 加 S236 補記；判官提示零改動（`judge_acceptance.py --check-parity` 逐字相同） |
| Grounded synthesis／feature flags 文件 | `confirmed` | `backend/README.md`（四個 flag；順手改正「生產全部 0」的過時句）、`.env.example`、`PROJECT_MASTER_SPEC.md` 環境變數、`CODEBASE_CONTEXT.md` Directory Map |
| New file or directory | `confirmed` | `PROJECT_INDEX.md` 加 `subjectCheck.ts`＋`_s236_subjectCheck.ts` 一列；`subject_check_probe.py` 加 `--export-rows` |
| Generated Markdown or durable artifact | `confirmed` | `SUBJECT_CHECK_DESIGN.md` 第八節；`JUDGE_PROMPT_FINDINGS.md` S236 節指向它；運行檔 `eval_runs/2026-10-07_s236_subject_live.json` 不含片段全文 |
| 後端 CORS 白名單 | `confirmed` | `env.ts` 移除 `tender-garnet-hqbd.here.now`（Leonard 指示刪除該 here.now 站點後的遺留；`jade-nirvana-99hh` 從未在白名單） |
| Governance rule change | `confirmed` | Kit v0.4.2 → v0.4.3（Draft 與頂層 dormant root 各一次，均先在臨時副本完整演練並逐字比對）；本專案自己的 §0–§14 未改 |
| 外部模型批次 | `confirmed` | `--smoke` LLM 4 次（Leonard 批准）；生產搜尋 254 次帶 `x-probe`、`synthesize:false`；首次跑因間隔 400ms 撞每 IP 限速，已停並改 7 秒 |
| Supabase 寫入／DDL | `not_applicable` | 零寫入；service key 唯讀 GET（計數、gold 窗片段） |
| Deploy | `confirmed` | PR #44 合併（`f9da565`）約 60 秒後 `/health` 換新、`cache_b` 181／306；D01 線上仍經判官作答，證明旗標未開。收工 PR `s236/closeout` 不改 `backend/` |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state 與 `PROJECT_INDEX` Branch / commit 列已更新 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對相等 |
| Playbook | `not_applicable` | 本節未 grep 全表、未開任何卡 |
| Product version / release milestone change | `not_applicable` | 平台仍 v3.3.10；旗標關閉，用戶不可見 |

### 2026-10-06 — S235（入庫補救 ＋ Kit v0.4.2 ＋ 路線乙離線設計與量度）

| Row | 狀態 | 備註 |
|---|---|---|
| 判官驗收集改動（CHECKLIST row 46 族） | `confirmed` | FT06 改標記錄於 `label_note`（讀到的原文逐字）；新題集 SX、HX 各自配獨立緩存，凍結 35 與其緩存未動；`--self-test` 0 failure、`--check-parity` 逐字相同；每批三輪、明示 `JUDGE_MODEL=gpt-4.1-mini` |
| Synthesis 前置閘改動 | `not_applicable` | 本節只做離線設計，`searchChannelB.ts` 由人手零改動；實作時須按該 row 先定案再量（設計文件第七節） |
| New file or directory | `confirmed` | `dev/PROJECT_INDEX.md` 加 `subject_check_probe.py`＋`SUBJECT_CHECK_DESIGN.md` 一列、Kit 快捷入口一列；judge harness 列補兩個新題集 |
| Generated Markdown or durable artifact | `confirmed` | `SUBJECT_CHECK_DESIGN.md` 已登記入 `PROJECT_INDEX`，`JUDGE_PROMPT_FINDINGS.md` S235 節與 `PROJECT_DECISIONS.md` ADR-00V 均指向它為唯一定義處 |
| Governance rule change | `confirmed` | Kit 升級改寫 `AGENTS.md` managed core 與六個 `dev/rules/*`（官方內容，本地附錄保留）；本專案自己的 §0–§14 未改。擴題紀律寫入 harness docstring（非治理檔） |
| Closeout/startup contract change | `confirmed` | Kit v0.4.2 新增 handoff 接收檢查與命名檢查；交接檔與開場訊息已按新版重寫並以 `closeout-status` 讀回 |
| Supabase 寫入／DDL | `confirmed` | +14（Option A 入庫兩份，Leonard 在 ops Issue 剔選批准）；零 DDL；`wiki_chunks` service key 唯讀 GET（gold 窗 552 片段、計數） |
| 外部模型批次 | `confirmed` | 判官 `gpt-4.1-mini` 72 次（SX、HX 各 12 題 ×3，Leonard「全做」批准）；生產搜尋約 40 次全帶 `x-probe`，其中 `synthesize:true` 2 次 |
| Deploy | `confirmed` | Render 由入庫 PR #42 觸發重新部署至 `e6015f3`，`/health` 實測；本收工 PR 不改 `backend/` |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4、`## User Environment` Git state 與 `PROJECT_INDEX` Branch / commit 列已更新 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對 |
| Product version / release milestone change | `not_applicable` | 平台仍 v3.3.10 |
| Playbook | `not_applicable` | 本節未 grep 全表、未開任何卡。可轉移教訓候選（未交提案）：「定標只讀預覽等於關鍵字搜尋」、「先凍結規則，再寫驗證題」 |

### 2026-09-29 — S234（白話狀態頁 ＋ 線上服務探測 ＋ 搜尋記錄本機報告）

| Row | 狀態 | 備註 |
|---|---|---|
| 新增或改動任何排程監察（CHECKLIST 第 68 列） | `confirmed` | `live_probe` 已登記入 `check_monitor_health.py` `WORKFLOWS` 與自我測試的 `expected`；`--self-test` 7 個 ALL PASS、`--prove-assertions` 11 條轉紅。該列本身加了 `ATTENTION_KINDS` 一項（整合進既有列，未新增規則） |
| 品質檢查／封版閘改動（第 56 列） | `confirmed` | `qc_report.py --self-test` ALL PASS（`attention` 九條新斷言）。「必須重跑 `--check` 並 commit」：由 `workflow_dispatch` 重生，機械人 commit `90fed59`，線上 `qc_report.json` 帶 4 項 `attention`。`qc_report.yml` 新增 `issues: read` 與「Status page logic test」步驟 |
| Monitoring / CI workflow change（第 37 列） | `confirmed` | `FRESHNESS_GUIDE.md` 只講兩個文件監察，線上探測不屬該類 → `not_applicable`；`CODEBASE_CONTEXT.md` Directory Map 不列 workflow → `not_applicable`，維護紀錄已加一條 |
| External API / service change | `confirmed`（部分未核實） | 無新外部服務。GitHub `issues.createLabel` 已對官方文件核對端點與參數；「標籤已存在回傳哪個狀態碼」與「`issues: write` 是否涵蓋標籤」文件未寫明，故建標籤為盡力而為、不擋警報 |
| New file or directory | `confirmed` | `dev/PROJECT_INDEX.md` 加 `live_probe`、`status_page_test.mjs`、`search_log_report.py` 三列與兩列驗證指令；看門狗列註明共 7 個 |
| Public behavior change | `confirmed` | 狀態頁 `status-07cc7942c0.html` 改版並已上線核實（桌面、手機、過渡狀態、有資料狀態）；`qc_report.json` 加 additive 欄位。README／CHANGELOG 屬產品文件，本頁為管理者專用 → `not_applicable` |
| Product version / release milestone change | `not_applicable` | 平台仍 v3.3.10；`backend/` 零改動，線上仍 `4140e9c` |
| Deploy | `confirmed` | Pages 部署兩次（#38、機械人 QC commit）均 success；Render 無須部署 |
| 外部模型批次 | `confirmed` | 無 LLM 呼叫。`text-embedding-3-small` 約 4 次（每次探測搜尋一次：本機 1、探測 workflow 1、QC 本機 1、QC workflow 1）；`synthesize:true` 0 |
| Supabase 寫入／DDL | `confirmed` | 零寫入、零 DDL；`search_log` 以 service key 唯讀 2 次 |
| Governance rule change | `not_applicable` | 未改 `AGENTS.md`；新增持久規則「搜尋內容不得進公開檔案」入 `dev/SEARCH_LOG_DESIGN.md` 第八節（唯一定義處）與 `PROJECT_DECISIONS.md` ADR-00W |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4 與 `## User Environment` Git state／Push 邊界已重寫（AI 不能合併） |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對 |
| Playbook | ⚠ `not_applicable` | 本節未 grep 全表、未開任何卡，按該庫規則不寫 usage 行。可轉移教訓候選（未交提案）：「橫額若綁著常設缺口就天天紅，分辨不出哪日出事」、「公開 repo 的 Issue 標題不可原樣顯示在自己的頁面」 |

### 2026-09-28 — S233（搜尋記錄與回答評分 v3.3.10 ＋ 185 題 gold 生產重跑）

| Row | 狀態 | 備註 |
|---|---|---|
| Supabase DDL | `confirmed` | Leonard 在 SQL Editor 執行 `backend/supabase/s233_search_log.sql`（刪註解版）。事前核實三個名稱不存在（PGRST205／PGRST202）；事後外部探針見 `/search_log` 與兩個 RPC |
| External API / service change | `confirmed` | `dev/CODEBASE_CONTEXT.md` 新增 search log 區塊；Test-verified 2026-09-28 生產實測 |
| New user-facing feature | `confirmed` | README 功能表與端點表、`dev/PROJECT_INDEX.md`、`CHANGELOG.md`；`K1_API_SPEC.md` 不涵蓋 Channel B 端點 → `not_applicable` |
| Product version / release milestone change | `confirmed` | `PLATFORM_VERSION` 3.3.10、README 標章與頁尾、CHANGELOG；凍結合約零接觸。`index.html` 頁尾 v3.3.3 屬既有漂移，`pending`（Open Priorities ③） |
| Mobile shell scope | `not_applicable` | 只在既有答案卡內加按鈕，無新入口或畫面 |
| Public behavior change | `confirmed` | 回應加 `log_id`（加欄位）；新端點 `POST /api/search/feedback` |
| Deploy | `confirmed` | #36 合併後 Render 部署，`/health` `4140e9c` |
| 外部模型批次 | `confirmed` | 生產 `synthesize:true` 1 次（驗收）· 生產 `synthesize:false` 189 次（`x-probe`）· 本機 2 次 |
| Eval run | `confirmed` | `dev/source/eval_runs/2026-09-28_s233_prod_gold.json` 入 repo，`EVAL_LATEST` 自動採用 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4 與 `## User Environment` Git state 已重寫 |
| Governance rule change | `not_applicable` | 未改 `AGENTS.md`、未加新 row |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並核對 |
| Playbook | ⚠ `not_applicable` | 本節未開 playbook 卡 |

### 2026-09-24 — S232（GitHub 電郵收窄 ＋ 警報 @mention ＋ GN10 curated footnote 入庫）

| Row | 狀態 | 備註 |
|---|---|---|
| 生產 Supabase 寫入 | `confirmed` | Leonard 批准（「全做」）。`footnote_fn_kg_teacher_pupil_ratio` 1 行，INSPECT before/after：17,006 → 17,007、footnote_curated 180 → 181。回退＝刪該 id 一行 |
| Chunk count display-sync | `confirmed` | 七檔 17,006 → 17,007（`app.html`、`index.html`、`README.md`、`K1_API_SPEC.md`、`knowledge.json`／`role_facts.json`／`dev/knowledge/role_facts.json` 的 `chunks` 欄），做法同 #27；凍結合約版本零改動 |
| Product version / release milestone change | `not_applicable` | 只同步片段數，`PLATFORM_VERSION` 維持 3.3.9；`CHANGELOG.md` 新增〔幼稚園師生比例〕條 |
| Public behavior change | `confirmed` | GN10 類查詢的答案由錯置改為 1:11；生產 `synthesize:true` 兩次實測 |
| Footnote cache reload | `confirmed` | Render 休眠後重啟 17:37:51Z，`/health` `cache_b.footnote` 181 |
| CI workflow change | `confirmed` | `monitor_watchdog.yml`／`backend_build_check.yml` 警報正文加 @mention；YAML 解析與 `node --check` 通過、build gate 綠。**未經真實警報觸發** |
| New file or directory | `confirmed` | `dev/ingest_s232_kg_ratio_footnote.py`（已登記 `dev/PROJECT_INDEX.md`）· `dev/source/2026-09-24_s232_*.json` 四份（既有目錄） |
| 外部模型批次 | `confirmed` | embedding 約 12 次 · 生產 `synthesize:false` 約 86 次（`x-probe`）· 生產 `synthesize:true` 2 次（Leonard 批准） |
| GitHub 帳戶／repo 通知設定 | `unverified` | 由 Leonard 在網頁改；帳戶設定有截圖，repo push 電郵設定無 API 可讀 |
| Workspace identity change | `confirmed` | 交接 `## Current Baseline` 4 與 `## User Environment` Git state 已重寫：`origin/main` `ef53da8`、線上 `f712172` |
| Governance rule change | `not_applicable` | 未改 `AGENTS.md`、未加新 row。log 維護兩套標準的衝突仍未解 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並讀回核對 |
| Playbook | ⚠ `not_applicable` | 本節未開 playbook 卡 |

### 2026-09-24 — S231（入口與路由盤點 ＋ v3.3.9 入口整理 ＋ 本機 CORS ＋ 判官基線 artifact ＋ GN10 生產實測）

| Row | 狀態 | 備註 |
|---|---|---|
| Product version / release milestone change | `confirmed` | `app.html` `PLATFORM_VERSION` 3.3.8 → 3.3.9 · README 標章 · `CHANGELOG.md` 新增〔入口整理〕條。**手改，未用 `bump_version.py`**（其 `--dry-run` 會改寫三個凍結合約）。生產 served 3.3.9 已實測 |
| Public behavior change | `confirmed` | 生產用戶可見行為不變：用量數字改為每次載入請求一次（兩分頁共用）；本機預覽改連 `localhost:8787`。後端 CORS 只在非 Render 環境放寬，生產實測未變 |
| New file or directory | `confirmed` | `dev/source/judge_runs/2026-09-24_s231_shipped_41mini.json`（既有目錄內新增 run 檔，目錄已在 `dev/PROJECT_INDEX.md`）。刪除 root 0-byte `main` |
| Stack or command change | `not_applicable` | 無 build／依賴／指令改動 |
| 外部模型批次 | `confirmed` | Leonard 批准「做判官驗收基線」：`gpt-4.1-mini` 凍結集 35 次 ＋ `--plumbing-check` 2 次；另 Leonard 同意「查」D01 前提：生產搜尋 4 次（帶 `x-probe`） |
| Anti-confab judge prompt 改動（row 46） | `not_applicable` | prompt 本體零改動（#31 只改註釋，`--check-parity` 通過）。本節只補基線，row 46 全套工具已照跑並分開報 false answer |
| `dev/source/JUDGE_PROMPT_FINDINGS.md` | `confirmed` | 新增 S231 節（基線數字、前置檢查、限制） |
| `dev/CODEBASE_CONTEXT.md` | `confirmed` | `app.html` 條目註明舊常數已合併為 `BACKEND_URL`（`mobile.js` 保留自己一份）。其餘零 stack／目錄／External Services 改動 |
| `dev/CHECKLIST_REVISE_FEATURE.md` | `not_applicable` | 內含 `REVISE_BACKEND_URL` 的 S160 功能設計記錄，屬歷史文件，刻意不改 |
| Workspace identity change | `confirmed` | `dev/SESSION_HANDOFF.md` `## Current Baseline` 4 與 `## User Environment` Git state 已重寫：`origin/main` = 線上執行碼 = `f712172` |
| Governance rule change | `not_applicable` | 未改 `AGENTS.md`、未加新 row。log 維護兩套標準的衝突仍未解，已在交接記錄 |
| `START_NEXT_SESSION_PROMPT.txt` | `confirmed` | 由交接檔唯一 fenced 區塊重生並讀回逐位元組核對 |
| Playbook | ⚠ `not_applicable` | 本節未開 playbook 卡 |

### 2026-09-21 — S230（S229 補寫收乾 ＋ PR #22 合併部署 ＋ vault 閘換訊號候選，判定不出貨）

| Row | 狀態 | 備註 |
|---|---|---|
| New file or directory | `confirmed` | `backend/scripts/_s230_gateSignalAB.ts`、`backend/scripts/_s230_leadOverlap.ts`、`backend/scripts/_s230_bypassCensus.ts`、`backend/scripts/_s230_judgeTakeover.ts`（唯一花外部模型呼叫的一支，內置 59 次硬上限），另 S229 留下的 `_s229_scaleOffset.ts`／`_s229_leadDetail.ts` 本節首次入 git。四支全部已登記 `dev/PROJECT_INDEX.md` Local QC Commands |
| Generated Markdown or durable artifact | `confirmed` | `dev/source/eval_runs/2026-09-21_s230_{gate_signal_ab,scale_offset_replay,lead_overlap,window_overlap}.json` 四份 ＋ `2026-09-22_s230_bypass_census.json`（185 題真實人口，是這一節唯一足以驗收任何 bypass 閘的證據），保留為近期證據（S229 沒有存過原始輸出，本節的 replay 就是為了補這一點） |
| Stack or command change | `not_applicable` | 無 build／依賴／指令改動；`npm run check` 未改 |
| Public behavior change | `not_applicable` | `FEATURE_VAULT_GATE_RAWVEC` 生產未設，未設＝改動前行為相同，且**判定不出貨、不應在 Render 啟用**。本節唯一到生產的行為改變來自合併 S228 的 PR #22（`kg_admin` 路由），該改動的驗收屬 S228 |
| 外部模型批次 | `confirmed` | Leonard 於 2026-09-22 明示批准：OpenAI、生產判官模型 `gpt-4.1-mini`、上限 59 次、stub 合成器。**實用 53 次**，errors 0。判讀標準已於跑之前寫入 `## Validation / QC` S230 第六批預先定案 |
| API or SDK behavior change | `not_applicable` | 無外部 API 端點改動。新增的 `bareCosineForChunk()` 用的是 `wiki_chunks` REST select，與兩個 overlay loader 同一形狀 |
| Governance rule change | `not_applicable` | 未改 `AGENTS.md`、未加新 row；本節依既有 row 41（Synthesis 前置閘改動）與 row 67（答案層評分改動）執行，並在 `## Validation / QC` 明示一處刻意偏離 row 41(d) 的理由（量不到時走判官而非維持舊行為，方向上更緊） |
| Workspace identity change | `confirmed` | `dev/SESSION_HANDOFF.md` `## Current Baseline` 4 已重寫：`origin/main` 與線上執行碼同為 `2e803ec`，遠端分支 `s228/expansion-knobs` 已被 GitHub 自動刪除 |
| `dev/source/judge_probe.py` | ⚠ `blocked` | row 41 要求 vault 門檻改動須跑此工具，但 S229 已證它不行生產路徑（embed 裸查詢＋全庫），照現狀跑只會報校準尺的數。**本節不改它** —— 它是人手答案鑰匙，要改須另立定案（另見它把「老師病假」誤標 CLASS_B 一事，S229 已用 `g04` 原文證明） |
| `dev/source/footnote_lead_probe.py` | ⚠ `pending` | `--self-test` PASS；row 41(a) 要求的生產 before→after **本節不跑**：旗標不在生產、footnote lead slot 未改、且候選判定不出貨。任何出貨決定之前必須補跑 |
| `dev/CODEBASE_CONTEXT.md` | ⚠ `not_applicable` | 零 tech stack／目錄／build／External Services／Key Decisions 改動。`bareCosineForChunk()` 屬既有 Supabase REST 用法，不構成新 External Service |
| `START_NEXT_SESSION_PROMPT.txt` | ⚠ `pending` | 本節未收工（Leonard 授權的是三件工，不是收工）。依核心 Persistence Gate 走 lightweight checkpoint：只寫當前狀態與證據，不重生鏡像檔 |
| Playbook | ⚠ `pending` | 本節套用了 `self-authored-probe-false-confidence` 的判斷（S229 已開卡）與「兩分佈重疊時調 threshold 係死路」那一條。**usage 行與提案本節未交** —— 按該庫規則，本節未 grep 全表亦未開新卡（是沿用 S229 已開的判斷），而三條可轉移教訓（stub 判官量到的是失去捷徑不是失去答案／比對文本必用專案單一口徑／宣告新缺陷前先查 PROJECT_INDEX 與 CODEBASE_CONTEXT）夠成熟但需要一份提案檔，留待下節 |
| `dev/source/judge_probe.py` | ✅ `confirmed`（角色已改，非重寫） | 檔頭寫入「只擁有 CLASS_A/B/C 案例集這個角色、不得用它驗收 bypass 條件改動」，並指向 `_s230_bypassCensus.ts` ＋ `_s230_judgeTakeover.ts`；已知錯標（`老師病假`）標示而不移動並附理由與數字影響。`dev/DOC_SYNC_CHECKLIST.md` row 41 驗收工具欄同步改寫 |
| `dev/source/judge_acceptance.py` | ✅ `confirmed`（零行為、零預設改動） | 檔頭標明過時段落描述 S211 之前的情況並保留原文；加執行期警告（未設 `JUDGE_MODEL` 即量錯舊配置）；記下 `judge_runs/` 零個 `gpt-4.1-mini` artifact 這個缺口。`--self-test` 0 failure |
| 外部模型批次（第二次） | ✅ `confirmed` | 判官模型敏感度診斷：OpenAI、`gpt-4.1-mini` 與 `gpt-4.1`、**6 次呼叫**（碼內硬上限），提示由生產產生。結論已記入 `## Validation / QC` S230 第八批，其中三項斷言**已收回** |
| `dev/PROJECT_INDEX.md` | ✅ `confirmed` | Local QC Commands 新增七列（六支 TS 探針 ＋ 一支 Python 分析器），每列寫明存在理由、上限與已知陷阱 |
| `dev/SESSION_LOG.md` | ✅ `confirmed` | 新增 S230 條（含四條 Fix Record：stub 判官讀錯、NFKC 口徑、探針崩潰、來源次序倒轉）＋ 補寫 S229 條 |
| `START_NEXT_SESSION_PROMPT.txt` | ✅ `confirmed` | 由交接檔唯一 fenced 區塊重生（78 行 / 6,760 bytes）並讀回逐位元組相同；檔內全文僅一份 |
| PR #26 合併 | ⚠ `blocked` | 本節交接狀態（含 `dev/SESSION_HANDOFF.md`）在分支 `s230/prereqs` 上。`main` 受 ruleset 保護，合併需 Leonard 授權 —— **未獲授權，故此項為 blocked**，邊界已寫入 `## User Environment` Git state 與開場白 |

### 2026-09-16 — S228（展開機制旗標 ＋ 幼稚園搬遷津貼路由 ＋ scripts 型別閘）

| Row | 狀態 | 備註 |
|---|---|---|
| New file or directory | `confirmed` | `backend/tsconfig.scripts.json`、`backend/scripts/_s228_rerankCeiling.ts`、`dev/_s228_ceiling_report.py` 已入 `dev/PROJECT_INDEX.md`（QC 指令行）。`backend/scripts/_s228_expansionAB.ts` 一度建立後**已退役**（`_s226_knobAB.ts --set` 逐位元組複製得到同一輸入，實證三條），索引行已改寫指向 knobAB |
| Generated Markdown or durable artifact | `confirmed` | `dev/source/eval_runs/2026-09-16_s228_*`（六個 arm 各 4 檔）、`_s228synth*`、`_s228cal/_s228full/_s228rest_rubric_judge.json`、`_s228ceiling.json` 全部歸類為**保留的近期證據**（判官與上限數字會被下一節引用）；煙霧測試與等價性驗證的臨時 artifact 已刪 |
| Stack or command change | `confirmed` | `backend/package.json` 的 `check` 改為串跑兩個 tsconfig，另加 `check:scripts`；`dev/PROJECT_INDEX.md` Local QC Commands 已更新（路由回歸 63/63、展開旗標不變式、上限探針與報告自檢、scripts 型別閘）|
| Public behavior change | `not_applicable` | 三個 `EXPANSION_*` 旗標生產一律未設，未設 = 改動前逐位元組相同；`kg_admin` 路由改動只影響含「幼稚園」的查詢，前端與對外契約零改動 |
| API or SDK behavior change | `not_applicable` | 無外部 API 端點改動；本節唯一外部呼叫是既有的 embedding 與合成／判官模型 |
| Governance rule change | `confirmed` | `dev/DOC_SYNC_CHECKLIST.md` 新增「查詢展開機制改動」row（六項要求，含「harness 必須逐條記低送去 embed 的所有字串」與「結論要兩層都報並附逐條 migration」）|
| Workspace identity change | `confirmed` | `dev/SESSION_HANDOFF.md` `## User Environment` 已記本節收工的 HEAD／branch／worktree／未 commit 狀態 |
| 檢索路由改動（CHECKLIST row） | `confirmed` | `route_regression` 63/63（新增 9 條：2 正向 ＋ 7 對照組）· 改碼前紅測準確紅 3 條 · blast radius 185 條只 2 條改路由 · 生產配置 `FEATURE_ROUTE_FIRST_SEARCH=1` 實測 |
| 查詢展開機制改動（CHECKLIST 新 row） | `confirmed` | `_s226_knobAB.ts` 開跑前兩行 `invariant OK` · 六個 arm 劑量曲線 ＋ 七次重跑噪音底線 · 兩層數字與逐條 migration 已記入 `## Validation / QC` |
| 答案層評分改動（CHECKLIST row） | `not_applicable` | 未改判官的 rubric、門檻、校準集或模型；只是使用它。判決連同 `judge_health` 與 `needs_human_review` 一併記錄 |

### 2026-09-08 — S218（起手探針節，零程式碼改動）

| Row touched | Status | Note |
|---|---|---|
| Workspace identity change | `confirmed` | `dev/PROJECT_INDEX.md` `## Workspace Identity` Branch / commit 列已由 `612e13e` 更新為 `0f8a7c9`，並註明 Render 報舊 commit 屬正常（零執行碼差異，`git diff --name-only 612e13e..HEAD -- backend app.html` = 0）。 |
| Closeout/startup contract change | `confirmed` | `dev/SESSION_HANDOFF.md` 五節狀態重寫（`Current Baseline` 1–2、`Validation / QC`、`Risks / Blockers` 1、`Open Priorities` 整段重生、`Last Session Record` 重生為 S218）；治理側兩項原文移入 `## Backlog`；`START_NEXT_SESSION_PROMPT.txt` 由開場白重生並 mirror 驗證。 |
| Release | `not_applicable` | 本節零 push、零部署、零 flag 啟用。 |
| Public behavior change | `not_applicable` | 零程式碼改動；生產跑的執行碼與 S217 部署那次相同（已實測 0 個檔差異）。 |
| Governance rule change | `not_applicable` | `AGENTS.md` 與 rule pack 本節未動。 |
| API or SDK behavior change | `not_applicable` | 無端點增減、無簽名改動。 |
| New file or directory | `not_applicable` | 無新檔。 |

### 2026-09-07 — S217（七個積壓 commit push 上主線並部署）

| Row touched | Status | Note |
|---|---|---|
| Release | `confirmed` | `42b1441..612e13e` push 至 `origin/main`；Render push-to-main 自動部署，`/health` 實測 `commit=612e13e`、`started_at` 19:26:49Z、`cache_a.warm` 455。推之前過齊 §3c 機器驗證閘（check 0 / build 0 / grounded 48-48 / route 46-46）。 |
| Workspace identity change | `confirmed` | `dev/PROJECT_INDEX.md` `## Workspace Identity` 的 Branch / commit 與 Uncommitted change summary 已按 S217 實測更新（`612e13e`，分歧 0/0）。 |
| Closeout/startup contract change | `confirmed` | `dev/SESSION_HANDOFF.md` 四節狀態重寫 ＋ `Last Session Record` 重生為 S217（S216 降級原文保留）；`START_NEXT_SESSION_PROMPT.txt` 由 fenced block 重生，mirror 逐位元組相等。原內容的頭號紅旗已成事實錯誤，故屬內容修正而非「為令 doctor 收聲而重生」。 |
| Public behavior change | `confirmed` | **本節初判 `not_applicable` 是錯的，Leonard 追問後逐個 hunk 核對已更正。** 本節雖零程式碼改動，但 push 令 S213/S214 的既有 commit 上生產：`searchChannelB.ts` 的 **establishment 路徑改動沒有任何 flag 保護、已生效**（觸發條件：staffing 路由 ＋ query 含「N 班」）。`regression:grounded` 那條斷言的範圍**只是合成 prompt**，不覆蓋整個系統，不足以支撐「零行為改動」。其餘執行碼已逐個 hunk 確認零行為改動。詳見 `dev/SESSION_HANDOFF.md` `## Current Baseline` 第 4 項與 `dev/SESSION_LOG.md` S217 第 8 點。 |
| Governance rule change | `not_applicable` | `AGENTS.md` 與 rule pack 本節未動。 |
| API or SDK behavior change | `not_applicable` | 無端點增減、無簽名改動。 |
| New file or directory | `not_applicable` | 無新檔。 |

| Session-log maintenance | `confirmed` | §4a 觸發（494 行 > 400）。`--self-test` 5/5 → `--apply`：494→197 行、8→3 條，5 條入 `dev/archive/SESSION_LOG_2026_Q3.md`。無損已驗證。 |
| Playbook 提案（§14） | `confirmed` | `inbox/2026-09-07-policychecker-flag-gated-not-behavior-neutral.md` ＋ `usage/policychecker.log.md` 一行 `lookup`。零接觸 trunk，已推上（`b0f69ec..8508a94`）。 |

**registry 補 row（`dev/DOC_SYNC_CHECKLIST.md`）**：本節改動類別「既有 commit 上主線並觸發部署（零程式碼改動）」在該檔無任何 row 匹配，按其 Anti-pattern guard **已先補 row 再繼續**，未靜靜略過。

**沿用 S216 的 blocked 項**：`INIT.md` FILE 1 mirror 仍然 blocked（OP ⑦），本節未觸及、狀態不變。

### 2026-09-07 — S216（Agent Handoff Kit v0.3.29 → v0.3.66 升級）

| Row touched | Status | Note |
|---|---|---|
| Governance rule change | `confirmed` | `AGENTS.md` managed core、八個 rule pack、`RULE_PACKS.md` 均由官方 v0.3.66 更新；複雜度預算由 Kit 自身管理，本項目未新增自訂 core 規則。 |
| Closeout/startup contract change | `confirmed` | `AGENTS.md` §4 契約更新；`dev/SESSION_HANDOFF.md` 補回 `Validation / QC`、`Risks / Blockers` 兩節與 `Reconstruction evidence`；`START_NEXT_SESSION_PROMPT.txt` 由 handoff 唯一 fenced block 重生並經 prompt mirror check 讀回。opening message schema 與 workspace identity 均在。 |
| Workspace identity change | `confirmed` | `dev/PROJECT_INDEX.md` `## Workspace Identity` 已按 S216 唯讀 git 探針更新 branch/commit（`6cb80c6`，領先六個）、未提交摘要（17 檔），並新增兩行：Kit 檔案版本控制缺口、根目錄平行安裝。 |
| New file or directory | `confirmed` | `dev/rules/closeout.md` 與 `dev/governance_migrations/2026-09-07T18-23-33-046Z-*/` 已記於 `dev/PROJECT_INDEX.md`。 |
| Public behavior change | `not_applicable` | 本節零程式碼、零檢索、零產品行為改動。 |
| API or SDK behavior change | `not_applicable` | 同上。 |
| Release | `not_applicable` | 未 commit、未 push、未部署。 |

**跨檔 blocked 項（`dev/DOC_SYNC_CHECKLIST.md`）**：row「Governance rule change (AGENTS.md)」與「New governance file added to install」要求同步 `INIT.md` FILE 1 mirror，狀態 **`blocked`**。理由：`INIT.md`（1,036 行，2026-05-10）鏡像的是 package 化之前的 AGENTS.md 結構（§4a／§5a／§11a），Agent Handoff Kit v0.3.66 核心沒有這些章節，機械同步會產生錯誤鏡像。解封條件：先決定 `INIT.md` 是否已退役。已開為 `dev/SESSION_HANDOFF.md` `Open Priorities` ⑦。

## S219 — 2026-09-08（185 題閘 ／ 根因調查 ／ overlay 暖機修復）

- `dev/SESSION_HANDOFF.md` — ✅ 已同步（Current Baseline 1–3、5 重寫；Validation 收攏為一段；Risks 第 2 項結案＋新增 5–7；Open Priorities 整段重生；Last Session Record 重生為 S219；開場白重生；State Reconciliation 加四段）
- `dev/SESSION_LOG.md` — ✅ 已同步（S219 條，含兩次自我推翻的 Fix Record）
- `dev/PROJECT_INDEX.md` — ✅ 已同步（新工具行、QC 指令行、Branch/commit、Uncommitted）
- `dev/CODEBASE_CONTEXT.md` — ✅ 已同步（`/health` 新增 `cache_b`、兩支新工具、AI Maintenance Log 兩條）
- `dev/DOC_SYNC_CHECKLIST.md` — ✅ **新增一登記行**（後端啟動期快取暖機／`/health` 狀態欄新增；原本無任何行涵蓋此類改動，依 §3 反模式守則先補行）
- `START_NEXT_SESSION_PROMPT.txt` — ✅ 由交接檔唯一 fenced 區塊重生並驗證逐位元組相等
- `backend/README.md` — ⚠ Skipped：本節未改 flag 行為；遺失的 5 行 flag 說明仍是 OP③，不在本節範圍
- Playbook usage — ✅ 兩行已 append（`throttled-api-not-empty-data` applied、`inspect-live-infra-before-ddl` lookup）

## S226 — 2026-09-15（185 題 gold 重跑 ／ 片段層第一次量到 ／ 生產旗標行為核實）

命中 DOC_SYNC_CHECKLIST **row 60**（檢索準確度量度改動 —— 改了 `_s213_run_gold.py` 的匯總定義）與 **row 56**（品質檢查／封版閘改動 —— 該匯總令 `EVAL_CHUNK_LAYER` 由 `NOT_MEASURED` 轉為有數）。**未命中 row 44**（檢索 eval harness 改動）：`eval_retrieval.py`／`eval_queries.json` 一個字都沒動，query set 與 `expect_any` 斷言零改動。**未命中任何檢索改動 row**：`SOURCE_SETS`／`TOPIC_KEYWORDS`／`QUERY_EXPANSIONS`／門檻／spotlight 全部未改，`backend/src` 零改動。

- `dev/_s213_run_gold.py` — ✅ 改動本身（新增 `summarize()`，放在 `score_item` 旁邊作單一來源；本檔 run 的 `summary` 改為用它）。**未改任何判分規則**：`score_item`、NFKC fold、簽名比對逐字未動，故 row 60 的「改比對規則必同時改兩處」`not_applicable`。
- `dev/_s219_score_before_after.py` — ✅ 改為 `from _s213_run_gold import score_item, summarize`，刪去本地重複定義（33 行），新增 5 條斷言。
- `--self-test` 兩支 — ✅ `confirmed`，皆 ALL PASS（11 條／7 條）。**「先證它會紅」已做**：注入 `chunk_FAIL` 硬寫 0（即 S225 修掉的同族缺陷）→ 3 條轉紅；還原後 `shasum -a 256` 前後相同（`c1e3f57f…`）。
- `dev/_s213_gold_all.json` 標籤 — **未改**，故 row 60 的「改標籤必重跑 `_s213_validate_gold.py`」`not_applicable`。⚠️ 但**另有一項 `blocked`**：gold 標籤自 S223 SAG 換版後從未重新核實，`_s213_validate_gold.py` 要語料快取而預設路徑指向已消失的 scratchpad；5 條以 `g24` 為預期或替代來源者（`cpd_mainland_promotion_tour` 的 `verified_by.chunk_id` 指向已刪語料）現時無法對活語料重驗。判分本身走 source_id 與段落簽名、不靠該 chunk id，故不影響本節數字，但標籤新鮮度算**未驗**。
- `qc_report.json` — ✅ `confirmed`，已重跑 `--check` 並 commit（row 56 明文要求：靜態頁不重生等於改了邏輯而公開面仍是舊數）。逐行 diff 只有 12 加 13 減：`NOT_MEASURED` 1 → 0、`NO_UNMEASURED` NOT_MET → MET、`EVAL_CHUNK_LAYER` NOT_MEASURED → FAIL、releaseGate 4/15 → 5/15，其餘檢查零變動。
- `dev/source/qc_report.py` — **未改**。row 56 的「改基準值必同時改斷言」`not_applicable`。⚠️ **一項已知缺陷刻意未修**：`latest_eval_run()` 的選檔永遠揀旗標關閉側（見 HANDOFF Risks 9、Open Priorities ③(e)），因為「哪一份 run 代表生產」屬 release policy，須 Leonard 拍板；三個選項已寫入該處。
- `dev/PROJECT_INDEX.md` — ✅ `confirmed`。Local QC Commands 四行 `Last verified` 更新為 2026-09-15（S226）並附實測摘要；**新增一行**登記「生產 gold 實測」指令。更新後逐行核實表格分隔符數目未變（5 → 5，四行皆同），避免 S225 那個洗走原格內容的手法。
- `dev/SESSION_HANDOFF.md` — ✅ 已同步（`Current Baseline` 5 與**新增第 7 項**檢索準確度基線；`Validation / QC` 新增 S226 段；`Risks` 2(c) 結案改寫 ＋ **新增第 9 項**；`Open Priorities` ①②③ 與 Recommended next step 重寫）。marker 數目前後皆 35，H2 數目前後皆 67。
- **【第二批，Leonard 重建語料快取並拍板選項 A 之後】**
- `dev/_s213_gold_all.json` — ✅ 改了**一條**標籤（`cpd_mainland_promotion_tour`：`verified_by.chunk_id` 重錨、`expected_page` 188 → 191、note 寫明理由；簽名與 `expected_source_any` 一字未改）。**row 60 要求的重跑已做**：`_s213_validate_gold.py` 由 183/185 變 **184/185**。並已實證重錨對判分零影響（重跑計分器後兩側 summary 逐項相同，唯一 diff 是時間戳，已還原）。
- `hr_appraisal` — `blocked`（刻意）：錨點失效之外，**該題簽名講收生／學生表現評核的利益衝突，與 query「教師評核」的 intent 不符**，已開原文讀過兩個帶該段的片段。依 row 60「不通過即隔離，不可靜靜修好」維持隔離，等 Leonard 決定重寫 query 抑或換簽名。
- `dev/_s213_corpus.py` — ✅ `DEFAULT_CACHE` 由某一節 scratchpad 的絕對路徑改為 repo 內 `dev/source/.store_cache.json`，`S213_STORE_CACHE` 仍可覆寫，重建指令寫在常數旁邊。**這是 gold 標籤兩節沒重驗的機械根因。**
- `.gitignore` — ✅ 新增 `dev/source/.store_cache.json`（28MB 生成檔，等同語料副本，不得入 git）。已 `git check-ignore -v` 核實命中。
- `dev/source/qc_report.py` — ✅ 選檔改為優先生產端點（Leonard 拍板 **選項 A**）：新增 `measures_production()` 與 `eval_source_kind()`，`latest_eval_run()` 改為分流並回報所選檔是否生產、以及有無更新的 run 未被採用。**未動任何 `BASELINE` 值**，故 row 56 該項 `not_applicable`。新增 **7** 條斷言，紅測（選檔打回 `runs[0]`）準確轉紅，還原後 `shasum -a 256` 相同。
- `qc_report.json` — ✅ 已再重跑 `--check` 並 commit。`EVAL_LATEST` 現量度自 `2026-09-15_s226_prod_gold.json`（生產）：PASS 121／FAIL 44／errors 1；`EVAL_CHUNK_LAYER` 由 54/112 變 58/107。**閘計分零變動**（5/15、ERROR 4、`NOT_MEASURED` 0、overall ERROR）。
- `dev/PROJECT_INDEX.md` — ✅ 再更新四行 `Last verified`（`--check`、標籤重驗、準確度量度、工具自檢），逐行核實分隔符數目仍為 5。
- 六支工具自測 — ✅ `confirmed`，全部 ALL PASS。本節共新增 **12** 條斷言、做過 **2** 次紅測。
- **【第三批，③(b) 兩個 registry ERROR】** 命中 row 56。
- `dev/source/qc_report.py` — ✅ `check_registry_drift()` 補傳第七個參數 `monitorable_parents(sources)`。**未動 `BASELINE`**，該項 `not_applicable`。新增 **2** 條斷言（盯呼叫點 ＋ 確認該集合非空），紅測（再次漏傳）準確轉紅，還原後 `shasum -a 256` 相同。
- `dev/source/check_registry_drift.py` — **未改**：它一直有傳該參數，數字一直是對的。兩邊分歧的成因在閘那邊。
- `qc_report.json` — ✅ 第三次重跑 `--check` 並 commit：PASS 12 → 13、ERROR 4 → 3、`REGISTRY_SERIES` FAIL → PASS。
- `dev/source/source_registry.json` — **未改**。`REGISTRY_UNMANAGED` 的修法是生產寫入（把 2 行 chunk 的 `source_id` 由 `stat_integrated` 改為 `stat_integrated_edu`），**未得 Leonard 明示批准，本節不做**；亦刻意不用「替 `stat_integrated` 另開一個 registry 條目」這條路，因為那等於為同一份文件登記兩次（正是 `g33`／`eng_sss_guide_2021` 那種重複登記缺陷）。
- **【第五批，per-source 配額 A/B】** 命中 DOC_SYNC_CHECKLIST **row 44**（檢索改動必須有一對 before→after run 作證據）。**注意：本節沒有改任何檢索行為** —— 加的是一個未設即等於現行公式的量度旗標，所以 row 44 要求的 before→after 已附（`2026-09-15_s226cap8_{before,after}.json`），而生產行為零改動。
- `backend/src/api/searchChannelB.ts` — ✅ 新增 `capFromEnv()`（exported，供 harness 斷言）＋ `MAX_PER_SOURCE` 覆寫。**未設即原公式**，harness 啟動時先斷言這一點才開始花費。`npx tsc --noEmit` exit 0。
- `backend/scripts/_s226_capAB.ts` — ✅ 新增，已登記入 `dev/PROJECT_INDEX.md` Local QC Commands。與 `routeFirstGold.ts` 同一套安全性質（host allowlist、embedding 與 request 預算、逐題落盤）。
- `dev/source/eval_runs/2026-09-15_s226cap8_*` — ✅ before／after 一對 ＋ 原始 jsonl ＋ meta。
- `dev/PROJECT_INDEX.md` — ✅ 新增一行 Local QC Commands（配額 A/B）＋ `backend/` 那行補登 `MAX_PER_SOURCE` 旗標與「生產刻意不設」的理由。
- **生產旗標** — `not_applicable`：**沒有在 Render 設任何值**，亦不建議設（實測一換一）。若將來要設，須連同新的 before→after 一併記錄。
- **【第六批，Leonard「全做」授權的四項】** 命中 **row 44**（檢索改動必須有一對 before→after）與 **row 60**（檢索準確度量度改動／gold 標籤）。
- `dev/_s213_gold_all.json` — ✅ 改寫 `hr_appraisal`（新簽名取自 SAG §7.7 員工考績 p.208，全庫唯一命中；原簽名講的是收生利益衝突，答不到自己的 query）。**row 60 的重跑已做**：`_s213_validate_gold.py` **185/185，零隔離**（首次）。四個既有 run 已用新標籤重跑計分器，verdict 逐項不變（唯一 diff 是時間戳與 run 檔內回echo 的簽名字串）。
- `backend/src/lib/wikiRepository.ts` — ✅ 新增 `QUOTA_FAMILIES` ＋ `quotaBucket()` ＋ `rerankLexical()`，兩條路徑（`searchWiki` 與 `searchWikiRoutedExact`）同步套用。**兩個 knob 未設即原行為**。**刻意不動 `SOURCE_ALIASES`** —— 它輸出到 Channel B sync manifest 的 `source_aliases`，語義是「同一份文件」，而校車五版不是。
- `backend/src/api/searchChannelB.ts` — ✅ 新增 `rerankQuery`（傳原查詢）。理由寫在 `WikiSearchOptions` 該欄註釋。
- `backend/scripts/_s226_knobAB.ts` — ✅ 由 `_s226_capAB.ts` 一般化（`git mv`）：`--set KEY=VALUE` 可重複、啟動時斷言每個 knob 在 before 側未設、逐題之間清掉。已登記入 `PROJECT_INDEX.md`。
- `dev/source/eval_runs/2026-09-15_s226{rerank,family}_*` — ✅ 兩對 before/after ＋ 原始 jsonl ＋ meta（row 44 的證據）。
- `dev/_s226_fix_unmanaged_source.py` — ✅ 新增並登記；**未執行**（生產寫入被分類器擋，待 Leonard 跑）。
- **生產旗標** — `not_applicable`：三個 knob 一律沒有在 Render 設值。出貨與否須另行決定；若出貨，`FEATURE_LEXICAL_RERANK` 須連同新的 before→after 與 waiver 紀錄一併處理。
- **未同步（刻意）** — 新發現的路由缺陷（`評核` → curriculum）未修、未加入 `route_regression.mjs` 的已知缺口清單：它不在本輪授權範圍，且修它屬檢索改動、要另一對 before→after。已記入 HANDOFF 第六批與 Open Priorities。
- **【第七批，`評核` 路由修正】** 命中 **row 44**（`TOPIC_KEYWORDS` 改動＝檢索改動，必須一對 before→after）。
- `backend/src/api/searchChannelB.ts` — ✅ `hr_admin` 正則補 `教師評核|員工考績|考績|教師表現管理|表現管理`；**刻意不動 `curriculum` 的裸「評核」**（那是「課程及評估指引」詞彙的入口，拆掉會換一個方向的缺陷）。理由與實測寫在該處註釋。
- `dev/source/route_regression.mjs` — ✅ 新增 4 條（3 條人事側 ＋ **1 條對照組**「中國語文課程及評估指引」→ curriculum）。46/46 → **50/50 PASS**。
- **before→after 一對** — 見第七批量度；`before` 直接用同日的 `2026-09-15_s226_route_first_after.json`（同語料、同日、同旗標側），不必另跑一次 before。
- **【第八批，合成側 A/B】** 命中 **row 41**（Synthesis 前置閘／判官閘相關改動 —— 「改呢類閘唔可以只靠 eval」）。本節沒有改任何閘的常數，但量度了一個**會改變窗口內容**的旗標對合成的影響，正是該 row 要求的那類證據。
- `backend/scripts/_s226_knobAB.ts` — ✅ 新增 `--ids` 與 `--synthesize`；llm／judge client 依 `server.ts` 同一方式建立。**修過一個擷取錯誤**：回應的欄位是 `synthesis` 而非 `answer`，而 OpenAI SDK 用自己的 `sdkFetch`、不經請求計數器，所以「空答案＋請求數沒升」看起來像合成從未執行。陷阱已寫入碼內註釋。
- `dev/source/eval_runs/2026-09-15_s226synth_*` — ✅ 38 題一對（含逐題 before/after 答案全文）。
- **結論（寫入 HANDOFF 第七批）** — 🔴 **出貨建議已收回**：檢索指標 +6／+7，但答案層面混合，逐對讀出 2–3 條退化。**`FEATURE_LEXICAL_RERANK` 不應在 Render 啟用，直至有答案層面評分器。**
- **row 41 未滿足的部分** — `blocked`：該 row 要求 `footnote_lead_probe.py` 一對 before→after 與（涉 vault 門檻時）`judge_probe.py`。本節**未跑這兩支** —— 但已從 A/B 原始檔算出 lead 換人 2 題、判官常態繞過翻轉 **0** 題（權重 0.05），作為影響半徑的下限證據。若要啟用旗標，這兩支仍須補跑。
- `dev/SESSION_LOG.md` — ✅ `confirmed`，S226 條已寫入（含四條 Fix Record、consolidation、log maintenance no-op 理由、evidence disposition、prompt mirror 結果、boundary）。
- `START_NEXT_SESSION_PROMPT.txt` — ✅ `confirmed`，由交接檔唯一 fenced `text` 區塊重生並讀回**逐位元組相等**（78 行，sha256 `7a92bd31…`）。
- `dev/PROJECT_INDEX.md` workspace-health 行 — ✅ `confirmed`，更正「CLI 本機未安裝」的長期記載（S226 經 `npx` 實測可跑）。
- **機器閘** — ✅ `confirmed`：`closeout-status` 第一次報 `blocked` 並指出 lifecycle 配對，依其指示重生 Open Priorities 後重跑。**這是本節唯一由機器閘捉到的錯。**
- `dev/CODEBASE_CONTEXT.md` — `not_applicable`：技術棧、目錄、build 指令、External Services、Key Decisions 本節皆未變（新增的是量度 knob 與腳本，已登記入 `PROJECT_INDEX.md`）。
- **Playbook 提案** — `pending`：本節有兩項可轉移經驗值得交（「重排不可用候選集做 DF 語料」「檢索指標與答案質素之間還有一層」），但依該庫規則只在經驗夠穩定時才交；重排未出貨，故留待下節決定出貨與否再交。
- `START_NEXT_SESSION_PROMPT.txt` — `pending`：同上，收工由開場白區塊重生。
- 外部同步 — `not_applicable`：零 Supabase 寫入、零 DDL、零公開契約改動（`knowledge.json`／`guidelines.json` 未動，`FREEZE_CONTRACT` 仍 PASS）、零 Render 設定改動、零 flag 改動。外部呼叫只有 `text-embedding-3-small` 283 次與 185 次唯讀生產搜尋。

## S225 — 2026-09-14（AI agent 架構盤點 ／ 修好封版閘一項假綠）

命中 DOC_SYNC_CHECKLIST **row 21**（New project doc added）與 **row 56**（品質檢查／封版閘改動）。row 56 的五項要求逐項對帳如下。

- `dev/source/qc_report.py` — ✅ 改動本身（`is_gold_eval()` ＋ 選檔過濾 ＋ 判分守衛 ＋ 五條斷言）。**未動任何 `BASELINE` 值**，故 row 56 的「改基準值必同時改斷言」一項 `not_applicable`。
- `qc_report.py --self-test` — ✅ `confirmed`，ALL PASS。**「先證閘會紅」已做**：兩次針對性注入，(a) 打回 `.get("FAIL", 0)` → 兩條絕對值斷言轉紅；(b) 打回不過濾 `sorted()[-1]` → 只有選檔那條轉紅；兩次後皆以 `shasum -a 256` 核實還原。
- `qc_report.json` — ✅ `confirmed`，已重跑 `--check` 並 commit（row 56 明文要求：靜態頁不重生等於改了邏輯而公開面仍是舊數）。合併途中每日 cron 亦推過一次，以「取 main 版本再用修補版重新生成」解決，未手動合併生成檔。
- `dev/source/check_registry_drift.py --self-test` — ✅ `confirmed`，ALL PASS。
- `dev/PROJECT_INDEX.md` Local QC Commands `Last verified` — ✅ `confirmed`，三行更新為 2026-09-14（S225），並附本次實測結果摘要。⚠️ 更新過程中一度把原有結果摘要洗走，已補回並逐欄核實表格結構未損。
- `.github/workflows/qc_report.yml` — `not_applicable`，本節無新增前置自檢。
- `dev/AUDIT.md` — ✅ `confirmed`（row 21）。已登記入 `dev/PROJECT_INDEX.md` Directory Map，分類為**一次性凍結評估、非 current state**；並在 `dev/DOC_SYNC_CHECKLIST.md` 新增其更新觸發（`backend/src` 的 LLM 呼叫／旗標／判官閘／護欄改動即須覆核）。
- `dev/SESSION_HANDOFF.md` — ✅ 已同步（`Current Baseline` 4；`Validation / QC` 新增 S225 段；`Risks` 第 8 項；`Open Priorities` ③ 與 Recommended next step；`User Environment` Git state；`Last Session Record` 轉 S225）。
- `dev/SESSION_LOG.md` — ✅ 已同步（S225 條）。
- `START_NEXT_SESSION_PROMPT.txt` — ✅ 由開場白區塊重生並逐字元讀回核實（fenced block 全檔唯一）。
- 外部同步 — `not_applicable`：本節零 Supabase 寫入、零公開契約改動（`knowledge.json`／`guidelines.json`／`K1_API_SPEC.md` 一個字都沒動）、零 Render 設定改動。

## S224 — 2026-09-14（閘由偵測變阻擋 ／ 入庫改行 PR ／ 四條監察搬去 deploy key ／ 修好一個假 BLOCKER）

命中 DOC_SYNC_CHECKLIST **row 29**（Option A 自動入庫管道改動）、**row 36**（Monitoring / CI workflow change，含「必須記錄新 CI secret 依賴」）、**row 55**（封版閘基準值改動）、以及**本節新增的凍結契約 row**。

- `dev/SESSION_HANDOFF.md` — ✅ 已同步（`Current Baseline` 第 4／6 點；`Validation / QC` 新增 S224 段；`Risks` 第 4 條由 🔴 降為 ⚠️ 並把新的 deploy key 風險併入其第 ① 點以守住 §4 上限 7；`User Environment` 新增 **Push 邊界**一段；`Open Priorities` 依 §4 重生 5 項；`Last Session Record` 重生為 S224，S223 原文完整下移；`Handoff Sufficiency Check` 重生並**順手消除兩行重複的 `Reconstruction evidence`**；開場白重生）
- `dev/SESSION_LOG.md` — ✅ 已同步（S224 條）＋ **結構修復**：S223 與 S222 原本被困在 Entry Template 的 ````markdown fence 內，已提出 fence 外、次序不變、零內容改動
- `dev/archive/SESSION_LOG_2026_Q3.md` — ✅ **§4a 觸發後歸檔**（S219–S215 五條，主檔 402 → 187 行；逐條對帳 10/10 剛好一份）
- `START_NEXT_SESSION_PROMPT.txt` — ✅ 由開場白唯一 fenced block 重生，**五個錨點全通過**（marker 唯一／fence 唯一／log 內無全文副本／正規化相等／byte-for-byte，4,924 bytes / 62 行）
- `dev/PROJECT_INDEX.md` — ✅ 已同步（`backend_build_check.yml` 那一 row 改寫，載明**不得加回 `paths:`** 的理由與 deploy key 機制）
- `dev/CODEBASE_CONTEXT.md` — ✅ 已同步（Option A 步驟 6 新形態；**新 CI secret 依賴 `LEDGER_DEPLOY_KEY` ＋ `MAIN_REPO_PAT` 需 Contents:RW **及** Pull requests:RW**；AI Maintenance Log 兩條）
- `dev/DOC_SYNC_CHECKLIST.md` — ✅ **新增「凍結對外契約四個值改動」row** —— 這是 `FREEZE_CONTRACT` 假 BLOCKER 的根因：本來沒有任何 row 指向 `qc_report.py` 的 `want` 字典
- `qc_report.json` — ✅ 重跑 `--check` 並 commit（row 55 要求：不重生等於改了邏輯而公開面仍是舊數）。BLOCKER 1 → 0
- `dev/source/ops/README.md` ＋ `APPROVALS_FORMAT.md` — **not_applicable**：`dev/source/ops/` 是 gitignored，該 secrets 契約改為寫入 ops repo `edb-knowledge-ops` 的 `executor.yml` 註釋（commit `5e27d2d`）
- `check_monitor_health.py` 的 `WORKFLOWS` 表 — **not_applicable**：`backend_build_check.yml` 無 schedule，不計入 cadence 契約；`--self-test` ALL PASS 確認表仍一致
- `README.md` ／ `CHANGELOG.md` ／ `app.html` ／ `PLATFORM_VERSION` — **not_applicable**：本節零用戶可見行為改動、零前端改動、零版本 bump
- Supabase ／ `source_registry.json` ／ 凍結 JSON 三檔 — **not_applicable**：零寫入、零接觸（`knowledge.json` 仍 2.3.0／455）
- ⚠️ **未同步（已知，留給下一節）**：`dev/CODEBASE_CONTEXT.md` 的 AI Maintenance Log **S211–S223 十三節從未補條目**（本節補了 S224 兩條）；repo root 那個 tracked 的 0-byte `main` 檔案未清（已向 Leonard 報告，未獲指示）

## S223 — 2026-09-14（部署管道解封 ／ SAG 換版合併 ／ kgecg 去重 ／ 推翻一個交接結論）

- `dev/SESSION_HANDOFF.md` — ✅ 已同步（`Current Baseline` 六行全重寫；`Validation / QC` 新增 S223 段；`Risks` 仍 7 項但第 2／4／7 項改寫、移除已解決的 `guidelines.json` 分歧、新增 python 環境分裂；`Open Priorities` 依 §4 重生 5 項；`User Environment` 加 python 三揀二與生產寫入權限更正；`Last Session Record` 重生為 S223，S222 原文完整下移；開場白重生。**無損檢查：42 個 `ack` marker 改前改後一致**）
- `dev/SESSION_LOG.md` — ✅ 已同步（S223 條，含一次推翻交接結論與一次自我更正的 Fix Record）
- `dev/PROJECT_INDEX.md` — ✅ 已同步（Directory Map 加 `backend_build_check.yml` 與 kgecg 覆蓋率證據檔兩行；Local QC Commands 加 route-patch locator 自測一條）
- `CHANGELOG.md` — ✅ 新增三條（v3.3.6 對數收尾、v3.3.7 手冊換版並合併、v3.3.8 KG 指引去重）
- `guidelines.json`（公開端點）— ✅ **不再 Skipped**：S222 列為 Risks 6 的分歧本節清掉了。以 `app.html` 的 `GUIDELINES_REGISTRY` 為真源逐條對齊，移除 7 條、同步 32 個欄位，158 → **151**，`_meta` **2.6.1 → 2.6.2**（Leonard 拍板）
- `knowledge.json` / `role_facts.json` / `dev/knowledge/role_facts.json` — ✅ 已同步（`_meta.stats.chunks` 兩次由 `live_total_count()` 讀真數後改；`_meta.stats.guidelines` 158 → 151；`_source_refs` 移除 `g24`。**`_meta.version` 2.3.0 與 `facts` 455 未動**）
- `app.html` — ✅ 已同步（PLATFORM_VERSION 3.3.5 → 3.3.8；`g24` 瀏覽條目移除、短名對照清理、`_source_refs` 清 `g24`；`sag_2025_11` 標題改 2026年8月版；片段數三處）
- `README.md` / `index.html` / `K1_API_SPEC.md` — ✅ 已同步（badge v3.3.3 → v3.3.8〔S222 漏了兩版〕、片段數、指引數 171 → 170、公開端點 158 → 151，含更新後的差異註腳）
- `dev/source/source_registry.json` — ✅ 已同步（`sag_2025_11` 換版 ＋「id 不追版次」註釋；`g24` 標 deprecated；`kgecg_2017` 與 `g29` 註釋寫入 S223 完整量度，並明寫 `kgecg_2017` **不要重新入庫**及其 checklist 用途）
- `dev/vault/sag_2025_11/extract_sag_2025_11_repaged.txt` — ✅ 已重抽（`repage_pdfs.py --write`，275 頁 275 markers）。⚠️ **驅動器沒有備份舊檔**（`PILOT_LEGACY` 指向一個已改名的舊檔案，legacy 計 0），舊 2025-11 版 extract 只存在於 git 歷史（`aeca54c` 之前）與本節 scratchpad
- `dev/CODEBASE_CONTEXT.md` — ⚠ **not_applicable**：本節零 tech stack／build／External Services 事實改動。⚠️ 但 **python 環境分裂**（預設 `python3` 無 `fitz`／`openai`）已寫入交接 `User Environment` 與 Risks 6 —— 若日後判斷它屬 Product/System 層，應由此檔承載
- `dev/DOC_SYNC_CHECKLIST.md` — ⚠ **not_applicable**：S222 剛加的三行已涵蓋本節兩類改動（上游原地換版、標籤與內容不一致）；本節無新類別需要登記
- `START_NEXT_SESSION_PROMPT.txt` — ✅ 由交接檔唯一 fenced 區塊重生並讀回驗證
- `backend/src` — ✅ 已同步（`searchChannelB.ts` 兩行位置修正；`wikiRepository.ts` alias 註釋改寫並**明寫為何刻意保留** `g24` alias）
- Playbook — ✅ 見本節 usage 行

## S222 — 2026-09-13／14（標籤錯配家族 ／ 監察看門狗 ／ 兩個生產寫入 ／ 三次自我推翻）

- `dev/SESSION_HANDOFF.md` — ✅ 已同步（Current Baseline 六行全重寫；Validation 新增 S222 段含「未做」六項；Risks **由 11 收斂為 7**；Open Priorities 重生並取消 S221 的 ①；Last Session Record 重生為 S222，**S221 原文由 git 取回完整下移**；Workspace Identity git 快照；開場白重生。無損檢查：42 個 ack marker 與改前一致）
- `dev/SESSION_LOG.md` — ✅ 已同步（S222 條，含三次自我推翻的 Fix Record 與證據處置）
- `dev/PROJECT_INDEX.md` — ✅ 已同步（Directory Map 加 `registry_series.py`／`check_pgvector_release.py`／`check_monitor_health.py` 三行；Local QC Commands 加三條自測）
- `dev/DOC_SYNC_CHECKLIST.md` — ✅ **新增三登記行**（上游 EDB 文件原地換版怎樣驗、標籤與它實際服務的內容不一致怎樣修、新增排程監察要同步 `check_monitor_health.py` 的 `WORKFLOWS` 表）。依反模式守則：前兩類本節撞到時登記冊無任何行涵蓋，先補行再處理
- `CHANGELOG.md` — ✅ 新增兩條（v3.3.4 g37 標籤／重複條目、v3.3.5 家族一次過修完）
- `README.md` — ✅ 已同步（in-app 指引數四處 177 → 171，含解釋 171 vs 158 差異的註腳）
- `app.html` — ✅ 已同步（PLATFORM_VERSION 3.3.3 → 3.3.5；GUIDELINES_REGISTRY 六條改標籤、六條移除；短名對照同步清理）
- `dev/source/source_registry.json` — ✅ 已同步（八條：六條標籤改正、`arts_kla_guide_2017` 與 `g31` 標 deprecated，全部附 S222 證據註釋）
- `guidelines.json`（公開端點，158 份）— ⚠ **Skipped（刻意）**：它同樣帶住 `g37` 舊標籤與 `arts_kla_guide_2017` 重複，但在**凍結合約**（`_meta` 2.6.1）之內，動它要 bump 凍結版本。已列入交接 Risks 6 待 Leonard 決定
- `dev/CODEBASE_CONTEXT.md` — ⚠ **not_applicable**：本節零 tech stack／build／External Services 改動；新增的是監察腳本，已入 `PROJECT_INDEX.md`（依 §0a 分層，監察屬治理側工具而非 External Services 事實）
- `START_NEXT_SESSION_PROMPT.txt` — ✅ 由交接檔唯一 fenced 區塊重生（49 行 / 4,427 bytes）並讀回驗證逐位元組相等
- `backend/README.md` / `backend/src` — ⚠ not_applicable：本節零後端改動
- Playbook — ✅ 兩行 usage（`freshness-monitor-test-served-url` lookup、`cloud-routine-vs-local-task` applied）＋ 新提案 `inbox/2026-09-13-policychecker-watchdog-for-cron-monitors.md`，已 commit 並 push（`3d41612`）

## S220 — 2026-09-09（route-first 次序修正 ／ 重試時間預算 ／ 全站文案對正 ／ OP② 生產解決）

- `dev/SESSION_HANDOFF.md` — ✅ 已同步（Current Baseline 全重寫；Validation 收攏為 S220 一段；Risks 重生 7 項；Open Priorities 依 §4 重生 5 項並移除兩項已完成；Workspace Identity 加生產 flag 狀態；開場白重生。無損檢查：H2 標題與 ack marker 與改前完全一致）
- `dev/SESSION_LOG.md` — ✅ 已同步（S220 條，含一次自我推翻的 Fix Record）
- `dev/PROJECT_INDEX.md` — ✅ 已同步（`routeFirstGold.ts` 行註明 S220 改良、新增兩支工具行）
- `dev/CODEBASE_CONTEXT.md` — ✅ 已同步（route-first RPC block：啟用狀態＋次序＋重試預算；另修正 S215 兩處已被交接推翻的記載；AI Maintenance Log 兩條）
- `START_NEXT_SESSION_PROMPT.txt` — ✅ 由交接檔唯一 fenced 區塊重生（71 行）並讀回驗證逐位元組相等
- `backend/README.md` — ✅ **OP③ 已完成**（S215 事故中失去的 flag 說明已由碼重寫；先查證 git 內無任何副本，commit message 明寫非還原）
- `CHANGELOG.md` — ✅ 新增 v3.3.3 條目
- 公開文案（`README.md` / `K1_API_SPEC.md` / `app.html` / `index.html` / `q.html` / `t-purchase.html` / `embed-sample.html` / `mobile.js` / 三個 JSON 鏡像）— ✅ 已同步（`sources` 288／120 → 300、指引 161／152 → 177／158、badge 3.3.0 → 3.3.3、幻影文案、休眠頁 noindex、八個快取鍵）
- `dev/source/execute_ingest.py` — ✅ **新增 `sources` 自動同步**（step 5c）；此前 display-sync 只同步片段數，來源數靠人手改故漂了四個月
- Playbook usage — ⚠ **不適用**：本節未 grep 全表、未開任何卡，按該庫規則不寫 usage 行。兩條可轉移教訓已備妥提案待交（見交接檔 Pending）

### 2026-11-23 — S255（B5、B6：刪除文件標註功能，v3.3.16 → v3.3.17）

- Product version change — `confirmed`：`PLATFORM_VERSION` 3.3.17、`mobile.css`／`mobile.js`／`feedback.js` 的 `?v=`（`app.html`、`index.html`）、`index.html` 頁尾、README 標章與頁尾、CHANGELOG 新節。
- Tab withdraw / restore — `confirmed`（以刪除代替恢復）：tab 掣、`VALID_VIEWS`、`channels` 卡、使用手冊、常見問題、`TOUR_STEPS`（開場白由過濾後步驟數推算，核實顯示「兩大功能」）；`index.html` 隱藏功能卡與 CTA 一句；README 功能表、端點表、頁尾說明；`backend/README.md` 端點行。`mobile.js` 無標註引用。
- 外部服務／端點 — `confirmed`：四個公開端點移除；`K1_API_SPEC.md`、凍結合約零接觸。
- `dev/source/release_gate.json` — `confirmed`：刪兩條只屬該功能的人手檢查；`qc_report.py` 自測下限 6 → 4。
- `dev/CHECKLIST_REVISE_FEATURE.md`、`dev/DOC_ANNOTATE_FEATURE_DESIGN.md`、`CODEBASE_CONTEXT.md`、`PROJECT_INDEX.md` — `confirmed`（2026-11-23）：兩份設計文件頂部加「已刪除」橫額，`CODEBASE_CONTEXT.md` 四條模組／資料檔記載加「S255 已刪除」前綴；歷史記載不改寫。

### 2026-11-23 — S255 收工

- `dev/SESSION_HANDOFF.md`、`dev/SESSION_LOG.md`、`dev/PROJECT_INDEX.md`（Branch / commit）、`START_NEXT_SESSION_PROMPT.txt` — `confirmed`（差異式更新；鏡像由唯一開場區塊重生）。
- `dev/CODEBASE_CONTEXT.md` — `confirmed`：外部服務（通告 feed）與已刪模組記載已於 #133、#139 更新；本節無其他技術棧改動。
- README「`source_registry.json` 登記 300」一句 — `unverified`：registry 實數 317（含 deprecated），該句定義未核對，未改。

### 2026-11-24 — S256（遷往 policychecker.minny.app，v3.3.19 → v3.4.0）

- Product version change — `confirmed`：`PLATFORM_VERSION` 3.4.0、`?v=`（`app.html`、`index.html`，含新增的 `move-notice.js`）、`index.html` 頁尾、README 標章與頁尾、CHANGELOG 新節。
- 網址改動 — `confirmed`：`CNAME`、分享預覽、WhatsApp 分享連結、README、`K1_API_SPEC.md`、`embed-sample.html`、狀態頁、`qc_report.yml`、robots.txt、sitemap、`dev/PROJECT_INDEX.md`、`dev/SYSTEM_OVERVIEW.md`、`health-probe.md`；歷史紀錄與設計稿刻意不改。後端 `env.ts` 與 `backend/README.md` 加新來源（舊來源保留至轉駁停用）。**`check_downstream_sync`：`not_applicable`（非來源換版）。**
- 外部服務 — `confirmed`：minny.app DNS 加 `policychecker` CNAME；wongfu.net 的 `policychecker` CNAME 改指 Vercel（Leonard）；Vercel 專案 `policychecker-redirect`；GitHub Pages 網域與 HTTPS。**待做**：通告系統 `edb-dashboard.html` 連結、Google Search Console、2027 年 1 月底停用舊網址。
- 品牌 — `confirmed`：`brand/BRAND.md`、`AGENTS.md` 品牌開工檢查 v1（不在 git）；品牌資料卡一行在品牌 repo（未 commit）。
- `dev/SESSION_HANDOFF.md`、`dev/SESSION_LOG.md`、`dev/PROJECT_INDEX.md`、`START_NEXT_SESSION_PROMPT.txt` — `confirmed`（差異式更新；鏡像由唯一開場區塊重生）。
