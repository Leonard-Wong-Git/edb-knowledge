/**
 * searchChannelB.ts — Channel B: Semantic search over the LLM-wiki index
 *
 * Channel B searches the pre-embedded wiki_index.json (810 chunks from vault
 * extracts, approved facts, and statistical facts). Embeddings are pre-computed
 * — only the query is embedded at search time.
 *
 * Key design decisions:
 *   - Default top_k=8, min_score=0.30 (raised from 0.10 for relevance)
 *   - Statistical facts filtered out by default (include_statistical=false)
 *   - LLM synthesis: top 5 chunks sent to the synthesis model (env.ts getOpenAIModel) for a concise answer
 */

import { isSupabaseConfigured } from "../config/env.js";
import type { EmbedFn } from "../lib/embeddingClient.js";
import {
  searchWiki,
  searchWikiRoutedExact,
  preloadOverlayCaches,
  searchFootnotes,
  searchSpotlightSources,
  searchEstablishmentRows,
  footnoteInformativeBigrams,
  loadCircularIndex,
  resolveCircularSource,
  bareCosineForChunk,
  quotaBucket,
  type WikiContentType,
  type WikiSearchResult,
} from "../lib/wikiRepository.js";
import { overlapWith, queryInformativeBigrams } from "../lib/textBigrams.js";
import { circularTopic, parseCircularRef } from "../lib/circularRef.js";
import { selectPrimaryEvidence, synthesizeGroundedAnswer } from "../lib/groundedSynthesis.js";
import { checkSubjects, SUBJECT_DECLINE_PREFIX, subjectDeclineMessage } from "../lib/subjectCheck.js";
import type { LlmJsonSchema } from "../lib/llmClient.js";
import type { TopicId } from "../types/knowledge.js";
import { TOPIC_IDS } from "../types/knowledge.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type LlmFn = (prompt: string, format?: LlmJsonSchema) => Promise<string>;

/**
 * Why Channel B is degraded.
 *   "unconfigured" = Supabase env missing (static, all-or-none guard)
 *   "error"        = Channel B threw at search time (transient / infra)
 * The distinction MUST survive to the client so monitoring/eval can tell a
 * real failure apart from a misconfiguration (PROJECT_MASTER_SPEC §E.13).
 */
export type ChannelBDegradedKind = "unconfigured" | "error";

export interface ChannelBResult {
  id: string;
  text: string;
  title: string;
  source_id: string;
  url: string;
  topic: string;
  content_type: WikiContentType;
  fact_type: string;
  role?: string;
  school_level?: string;
  reference_year?: string;
  /** First PDF page number found in the chunk, if any */
  page?: number;
  score: number;
  channel: "B";
}

export interface SearchChannelBRequest {
  query: string;
  /** Optional topic filter */
  topic?: TopicId;
  /** Optional content_type filter */
  content_type?: WikiContentType;
  /** Minimum similarity score 0–1. Default: 0.22 */
  min_score?: number;
  /** Maximum number of results to return. Default: 8 */
  top_k?: number;
  /** Include statistical facts. Default: false */
  include_statistical?: boolean;
  /** Generate LLM synthesis answer. Default: true */
  synthesize?: boolean;
  /**
   * Enable automatic query-topic detection to restrict search to relevant
   * source documents and prevent high-volume sources (e.g. SAG) from
   * drowning out smaller but more relevant admin guides. Default: true
   */
  enable_topic_filter?: boolean;
}

export interface SearchChannelBResponse {
  query: string;
  channel: "B";
  /** false when Channel B is unconfigured/degraded; omitted (treated as true) otherwise */
  ok?: boolean;
  /** true when Channel B could not contribute (unconfigured OR a runtime failure) */
  degraded?: boolean;
  /** Discriminates *why* it degraded (unconfigured vs real failure) — see ChannelBDegradedKind */
  degraded_kind?: ChannelBDegradedKind;
  /** Human-readable reason for degradation (Traditional Chinese) */
  reason?: string;
  /** LLM-synthesised answer (Traditional Chinese, ≤~250 chars / 上限300) */
  synthesis?: string;
  total: number;
  results: ChannelBResult[];
}

/**
 * Reason text surfaced to clients when Channel B is unconfigured.
 * Exported so the combined handler can reuse the same message.
 */
export const CHANNEL_B_UNCONFIGURED_REASON =
  "Channel B 未配置（Supabase 環境變數缺失）";

/**
 * Reason text when Channel B threw at search time (transient / infra failure
 * — NOT a misconfiguration). Deliberately distinct from
 * CHANNEL_B_UNCONFIGURED_REASON so a real failure is never disguised as
 * "未配置" to monitoring/eval (was a promote-blocker — PROJECT_MASTER_SPEC §E.13).
 */
export const CHANNEL_B_ERROR_REASON =
  "Channel B 暫時無法使用（檢索服務異常）";

/** Build the standard degraded (Supabase unconfigured) Channel B response. */
export function degradedChannelBResponse(query: string): SearchChannelBResponse {
  return {
    query,
    channel: "B",
    ok: false,
    degraded: true,
    degraded_kind: "unconfigured",
    reason: CHANNEL_B_UNCONFIGURED_REASON,
    total: 0,
    results: [],
  };
}

/**
 * Build the degraded Channel B response for a real search-time failure
 * (an exception was thrown). Distinct kind + reason from the unconfigured
 * case so the combined handler never masks a transient/infra failure as
 * "未配置" — keeps Channel B failures visible to monitoring/eval.
 */
export function failedChannelBResponse(query: string): SearchChannelBResponse {
  return {
    query,
    channel: "B",
    ok: false,
    degraded: true,
    degraded_kind: "error",
    reason: CHANNEL_B_ERROR_REASON,
    total: 0,
    results: [],
  };
}

// ---------------------------------------------------------------------------
// Topic-aware source filtering
// ---------------------------------------------------------------------------

/**
 * Source sets by query category.
 *
 * Problem: sag_2025_11 has 415 chunks (14% of index) and covers many topics.
 * For narrow admin queries (procurement, HR), its sheer volume causes it to
 * dominate results, pushing out smaller but far more relevant guides.
 *
 * Solution: detect the query category from keywords and restrict the search
 * to the most relevant source documents.
 */
/**
 * S211 — sources whose text is an establishment table indexed by class count. Kept as its
 * own list rather than reusing SOURCE_SETS.staffing: the lexical pass must only reach text
 * where 「N 班的教學人員編制」 means a table row, not prose that happens to mention a class count.
 */
const ESTABLISHMENT_SOURCE_IDS = ["staff_est_pri"];

const SOURCE_SETS: Record<string, string[]> = {
  // S183 — 價值觀教育課程架構 (value_education route). EDB 4 key tasks 之一。
  // VE_CF_2026 正式版 (93 chunks, S183 入庫) + 配套 EDBC 3/2026 (edbc003_2026, prior 6 chunks)
  // + 試行版 2021 (existing) + 2023 EDBC 183 豐富 (existing, superseded_by 2026) + 中學課程指引 6A
  // (existing, 2017 德育及公民教育). Routed before curriculum so 價值觀 / 首要價值觀 / 立根中華
  // / 德育 / 公民教育 queries reach this dedicated corpus not generic 課程 search.
  value_education: [
    "values_edu_framework_2026",
    "edbc003_2026",
    "edbcm183_2023_values_edu",
    "sec_curr_guide_2017_booklet_6a",
    "edbcm076_2026",              // (auto) Option A watcher ingest
  ],
  /**
   * S212 — information security / cloud privacy (info_security route).
   *
   * Split OUT of digital_education rather than folded into it, on a measurement:
   * that route's QUERY_EXPANSIONS entry is 21 DEBP/AI terms long, and appending it
   * to a security query erases the query. Measured live on the shipped build with
   * enable_topic_filter:false, raw vs raw+expansion:
   *   「網絡安全運動」   g28  rank 0 (0.5728)  ->  ABSENT  (window all DEBP @0.72-0.74)
   *   「雲端運算 私隱」  pcpd rank 0 (0.6876)  ->  ABSENT  (window all DEBP @0.69-0.72)
   * Routing these into digital_education would therefore have made both WORSE, not
   * better, which is the opposite of what the priority that asked for it assumed.
   * This route carries NO expansion, for the same reason safety/gov_admin carry none.
   *
   * ⚠️ CORPUS CAVEAT — read before trusting this route. 40 of g28's chunks were read
   * one by one (S212): only 10 carry actionable advice (the two HKPF Zoom advisories —
   * meeting passwords, disable join-before-host, restrict screen sharing). The other
   * ~29 are five 2018-2022 EDBCM circulars announcing a cyber-security POSTER
   * distribution and a video-design CONTEST: prizes, entry forms, a 2018-07-27
   * submission deadline, a judging panel. That is the `ephemeral` class S209 defined,
   * but g28 is stamped `lifecycle: reference` because lifecycle is stamped PER SOURCE
   * and g28 is a 7-document hub whose documents do not share a lifecycle. So this
   * SOURCE_SET is ~44% expired event noise until that data is dealt with, and the
   * route's ceiling is set by the corpus, not by the routing.
   */
  info_security: [
    "g28",
    "pcpd_cloud_computing",
  ],
  // S171 — DEBP 中小學數字教育發展藍圖 / AI 素養 (digital_education route). 6 sources
  // ingested 2026-06-17 (209 chunks, topic=it). Cohesive digital-education corpus; routed
  // before curriculum so 數字教育/AI 素養/發展藍圖 queries reach it not generic 課程 search.
  // S183 — 擴 +edbcm_221_2025_smart_teaching (15 chunks, 智啟學教撥款計劃) 入 set; 通函
  // 內容係 AI 賦能教育撥款 + 校本實施承諾, 同 DEBP 路徑一脈。
  // S184 — 擴 +edbc008_2026 (12 chunks, 學校效率津貼) 入 set; 教育局通告第8/2026號,
  // 2026/27 起設立, 支持學校加快教育數字化轉型 (配合 DEBP), 同一脈絡。
  digital_education: [
    "debp_blueprint",
    "debp_exec_summary",
    "debp_ai_literacy_framework",
    "debp_ai_teaching_guide",
    "debp_ailf_example",
    "debp_ai_examples",
    "edbcm_221_2025_smart_teaching",
    "edbc008_2026",
    "edbcm073_2026",     // S186: QEF 電子學習撥款計劃 — 提供流動電腦裝置及上網支援 (2026/27)
    "edbc011_2026",      // S186: 教育局通告11/2026《中小學數字教育發展藍圖》正式通告 (補 DEBP corpus)
    "edbcm107_2026",     // S186: 學校落實 AI 教育規劃培訓 + AI 教師培訓 (第一期 2026/7-9)
    "edbcm113_2026",              // (auto) Option A watcher ingest
    // S194 — 《小學資訊與創新科技課程框架》「人工智能初探」範疇（試行版）正文 (18 chunks).
    // edbcm113_2026 is only the announcing circular (3 chunks = cover + summary); this is
    // the framework itself, so an 「人工智能初探」query has real content to answer from.
    "iit_ai_framework_2026",
    "edbcm152_2026",              // (auto) Option A watcher ingest
    // S209 — 學校資訊保安建議措施 (g28): 5 EDBCM circulars on cyber security plus the two
    // HKPF Zoom advisories. Nearest existing route; the keyword regex below still has no
    // security terms, so a bare 「資訊保安」query does not route here yet — that is a
    // retrieval change and needs its own before/after eval.
    "g28",
    "edbcm156_2026",              // (auto) Option A watcher ingest
    // S250 — was in no SOURCE_SET (see curriculum note).
    "debp_leaflet",  // 中小學數字教育發展藍圖（三摺頁小冊子）
    "edbcm229_2026",              // (auto) Option A watcher ingest
  ],
  /**
   * S241 — 小學資訊與創新科技科 (iit route): the 2026年10月 framework (59 chunks) and the
   * subject leaflet (5 chunks; the rollout years live only there). First tried as members
   * of digital_education: every IIT query then lost the framework entirely, because that
   * route's expansion string is DEBP vocabulary and the expanded embedding ranked the
   * blueprint above it. A route of its own, with no expansion, keeps the subject name as
   * the query. The AI-strand summary and its circular stay in digital_education as well.
   */
  iit: [
    "iit_curriculum_framework_2026",
    "iit_leaflet_2026",
    "iit_ai_framework_2026",
    "edbcm113_2026",
    "ct_programming_pri_2020",
  ],
  /**
   * S241 — 中學教學語言 (moi route). Four documents, all new to the store: the policy circular
   * (通告6/2009), the third-cycle arrangements, the 2027/28 school-based plan letter and the
   * 2026 FAQ. Measured before the route: the bare queries a user types (「教學語言政策」
   * 「微調中學教學語言」「母語教學」) returned only 中國語文 curriculum guides, which mention
   * 教學語言 in passing; 4/12 probes found a policy document at all. Five of the nine real
   * declines in search_log were this topic. S243 adds the 2021-04-29 third-cycle policy
   * letter, which the 07-06 letter says must be read with it (thresholds, 25% cap, 化時為科).
   */
  moi: [
    "edbc006_2009",
    "moi_3rd_cycle_policy_2021",
    "moi_3rd_cycle_2021",
    "moi_plan_2027_28",
    "moi_faq_2026",
  ],
  /**
   * S194 — 公民與社會發展科 (cgss route). Its corpus reached the index by accident: the
   * 公社科 C&A guide was stored under `ict_sss_2021` because the filename CS_CAG was read
   * as Computer Science rather than Citizenship and Social development, so 81 chunks of
   * this subject were served under the ICT title until S194 relabelled them to
   * `cgss_sss_2021`. Without a route the corpus is only reachable when it happens to win
   * the global ANN pass — measured 0.577 for 「公民與社會發展科」 but 0.484 for
   * 「一國兩制 課程」, which loses the global window. Keywords sit AFTER value_education
   * so 公民教育 / 德育 keep routing there, and before curriculum so the subject-specific
   * corpus is not diluted by generic 課程 search. This is also the standing suspect for
   * the long-running "cgss rank 低" monitor.
   */
  cgss: [
    "cgss_sss_2021",
    "ces_jss_2024",   // 公民、經濟與社會（中一至中三）— the junior-secondary feeder subject
  ],
  // ── PLAN-1b selective routes (S118) — matched before the broad production
  // categories below. SAG is intentionally allowed in `cpd`/`conduct` (their
  // gold lives in sag_2025_11) but stays bounded by the per-source quota, so
  // it does not re-introduce the §E.3 SAG-domination these tight sets avoid.
  cpd: [
    "sag_2025_11",
    "g06",
    "circ_edbc24017",
    "tdtf_report_2019",  // S142 §2: 教師專業發展專責小組報告 (T-standard / CPD policy origin)
  ],
  kg_admission: [
    "g26",
    "g25",
    "k1_admission_2627",   // S152: 2026/27 K1 入學安排 (通函 EDBCM81/2025 + FAQ), Discovery
    "kg_admin_guide",      // S152: 幼稚園學費涵蓋/售賣物品指引, Discovery
    "edbcm080_2026",       // S186: 通函80/2026 — 2027/28學年幼稚園幼兒班收生安排
  ],
  // S142 §5 — primary/secondary place allocation + student-info-management (P1/SSPA/S4/STIMS).
  // Distinct from kg_admission (KG-only). Most admission content is parent forms/HTML mechanism;
  // these are the thin net-new full-text policy docs.
  placement: [
    "edbc18_2019_sspa", "stims_guide_2025", "s4_placement_2026",
    "edbcm099_2026",              // (auto) Option A watcher ingest
  ],
  conduct: [
    "g05",
    "sag_2025_11",
  ],
  // SEN / 特殊教育 / 融合教育 (S138). Bare "sen" + 特殊教育/融合教育 queries previously
  // matched no category → fell through to a raw whole-index search at the 0.22 floor
  // and surfaced phys_sss mojibake (now dropped). This dedicated route narrows to the
  // real SEN corpus: g06 (PECG SEN sections) + sag_2025_11 + the student/general role
  // facts (SENCO gold) + g10《特殊學校課程指引》+ g19《全校參與模式融合教育運作指南》
  // (both backfilled S138 — §E.12 URL re-discovery) + sen_exam_arrangements_2025
  // 《為有特殊教育需要學生提供校內考試特別安排》(S141 backfill — sea_guide_c.pdf, distinct from g19).
  // routing-not-cutoff lever (S118 PLAN-1b). NB: new Supabase sources do NOT surface for a
  // topic-routed category until added to this allowlist (S135 backfill-allowlist coupling lesson).
  sen: [
    "g06",
    "sag_2025_11",
    "g10",
    "g19",
    "sen_exam_arrangements_2025",
    "cgss_2024",         // S152: 特殊學校課程指引資源 (2024) — alongside g10, Discovery backfill
  ],
  // 資優教育 / 天才 (S150). Bare 資優/資賦 queries previously matched no category →
  // whole-index search at the 0.22 floor; g14 (校本資優培育指引, ingested S146) + the new
  // gifted_policy_docs (S150: 資優教育政策文件2008 + 香港資優發展 HTML) had no route. This
  // dedicated set narrows to the real gifted corpus: gifted_policy_docs + g14 + g06 (PECG
  // gifted sections) + general role facts. routing-not-cutoff lever (S118 PLAN-1b). NB: must
  // precede `curriculum` in TOPIC_KEYWORDS (資優教育課程 contains 課程).
  gifted: [
    "gifted_policy_docs",
    "gifted_tp_resource_kit",     // S150: 校本資優教育資源套 (2024)
    "gifted_osalp_compendium",    // S150: 資優教育基金校外進階學習課程匯編 (OSALP)
    "gifted_ge_series",           // S152: 全民資優教育 + 校本學生才能庫 + 學術英才教育單元 (Discovery)
    "edbcm095_2026",              // S186: 通函95/2026 — 資優教育學校網絡計劃2026/27 + 教師專業培訓
    "g14",
    "g06",
  ],
  // (steam route has no source filter — plain retrieval + expansion only.)

  /**
   * School governance / IMC (法團校董會) — 校董會成立運作, 校董角色責任, 校董會會議,
   * 校董選舉/委任, 校監, 辦學團體, 校董行為守則, 法例提醒. S154 SBM-governance backfill
   * (sbm.edb.gov.hk references). MUST precede `finance` in TOPIC_KEYWORDS: finance owns
   * the substring `法團校董` (for g02 IMC-finance), so without an earlier governance route
   * any 法團校董會/校董會 query routes to finance and the governance corpus never surfaces.
   * This set bundles the new governance docs WITH g02 + coa_imc_1_19 so an IMC query gets
   * the full IMC doc family (governance + finance + 資助則例) in one route. routing-not-cutoff
   * lever (S118 pattern); S135 backfill-allowlist coupling (new Supabase source needs this
   * allowlist entry to surface in routed search).
   */
  school_governance: [
    "imc_establishment_operation",  // 法團校董會的成立與運作 (校本管理手冊 2014, 82pp)
    "imc_briefing_qa",              // 法團校董會簡介會問答 (2013)
    "imc_governance_supplements",   // 成立運作Ch5/角色責任/會議/法例提醒/良好管治/行為守則
    "imc_election_guides",          // 家長/教師/校友校董選舉指引 + 委任五步曲
    "g02",                          // 法團校董會財務管理指引 (IMC family)
    "coa_imc_1_19",                 // 資助則例 (IMC version)
    "sdp_guide",                    // 如何編寫學校發展計劃 (IMC service-contract) — S242: aided edition
    "sdp_guide_dss",                // S242: 如何編寫學校發展計劃 — DSS edition
    "smc_constitution_sample",      // S168: SMC 學校管理委員會章程樣本 (補 SMC 內容 gap, corpus 一直 IMC-heavy)
    "edbc016_2026",              // (auto) Option A watcher ingest
  ],

  /**
   * Finance / Procurement — 採購, 招標, 財務管理, 資助則例
   * Exclude SAG: its "門檻" references are teacher-registration thresholds,
   * not procurement thresholds; would drown out g01 (32 chunks).
   */
  finance: [
    "g01",               // 資助學校採購程序指引
    "g02",               // 法團校董會財務管理指引
    "coa_imc_1_19",      // 資助則例 (IMC)
    "fin_mgmt_notes_aided",   // S142: 資助學校財務管理注意事項
    "bank_choice_notes",      // S142: 學校選擇銀行注意事項
    "edbcm089_2026",          // S186: 通函89/2026 — 高中多元學習津貼 (其他語言及其他課程, 2026/27) — 津貼 routes here
    "edbcm096_2026",              // (auto) Option A watcher ingest
    // S204 — TOPIC_KEYWORDS.finance owns 資助則例 and precedes hr_admin, so every Code of
    // Aid query lands here, not in hr_admin. coa_imc_1_19 above is the IMC edition only;
    // these two are the primary / special school editions ingested in S204. They are also
    // listed under hr_admin because the staffing schedules they carry answer HR queries.
    "coa_pri_e", "coa_ss_e",
    "edbc015_2026",              // (auto) Option A watcher ingest
    "edbcm144_2026",              // (auto) Option A watcher ingest
    "edbcm134_2026",              // (auto) Option A watcher ingest
    "edbcm142_2026",              // (auto) Option A watcher ingest
    "edbcm197_2026",              // (auto) Option A watcher ingest
    "edbcm227_2026",              // (auto) Option A watcher ingest
    "edbcm223_2026",              // (auto) Option A watcher ingest
  ],

  /**
   * Basic Law and National Security Law Test (BLNST) — 基本法及香港國安法測試 (S242).
   *
   * Split from hr_admin for the same reason as staffing (S204) and staff_appraisal (S227):
   * hr_admin's QUERY_EXPANSIONS entry is leave/salary vocabulary, and it pulls a short
   * BLNST query into the g04/SAG leave passages. Measured 2026-11-02 on the live corpus,
   * best-ranked BLNST chunk (blnst_faq_2026 / edbcm170_2026_blnst / edbc13_2022_blnst):
   *     query                      hr_admin raw   hr_admin expanded   this route expanded
   *     基本法測試                       1               36                    1
   *     BLNST                          319              81                    1
   *     基本法及國家安全法測試             1               18                    1
   *     教師入職 基本法 國安法 測試          2               18                    1
   * The expansion below is the documents' own register; it is what makes the bare English
   * acronym work at all (raw cosine 0.25 → 0.75). Members are the sources that state BLNST
   * rules (ilike 「基本法*測試」 over wiki_chunks): circulars, FAQ, SAG appointment clauses,
   * supply-teacher and KG guides, surplus-teacher arrangements, student-protection circular.
   */
  blnst: [
    "edbcm170_2026_blnst",       // 通函170/2026 — 基本法及香港國安法測試
    "blnst_faq_2026",            // 2026年9月 常見問題
    "edbc13_2022_blnst",         // 教育局通告第13/2022號
    "sag_2025_11",               // 學校行政手冊（聘任條款）
    "supply_teacher_guide",      // 代課教師指引
    "kg_admin_guide_2026",       // 幼稚園行政手冊（聘任）
    "surplus_teacher_arr_2026",  // 過剩教師安排
    "edbc14_2023_student_protect",
  ],

  /**
   * Teacher entry qualifications — 入職資歷／師資訓練／學位教師入職條件 (S211).
   *
   * Split from hr_admin for the same reason staffing was (S204): the route exists to carry
   * a different QUERY_EXPANSION, not a different source list. Measured on
   * 「只修讀中學師資資格是否可以在小學任常額職位」 against the live corpus, ranking the two
   * chunks that actually state the rule (faq_edbc19011 答14 「資助小學的新入職教師必須持有本地
   * 學士學位（或同等學歷）及小學師資訓練」 / sag_2025_11 「入職資助小學擔任編制內助理小學學位
   * 教師(APSM)…必須…已完成小學師資訓練」):
   *     no route at all (today)   FAQ #10 (0.585)   SAG #63 (0.533)  → neither reaches the
   *                                                                   top-5 synthesis window,
   *                                                                   so the S177 judge
   *                                                                   correctly declined
   *     hr_admin expansion        FAQ  —           SAG  —            → OUT of the top 80; the
   *                                                                   leave/salary vocabulary
   *                                                                   (假期 批假 病假 168日)
   *                                                                   drags the vector into
   *                                                                   g04/SAG leave appendices
   *     this route's expansion    FAQ  #1 (0.709)  SAG  #9 (0.641)
   * The middle row is the point: hr_admin is the intuitive home for an 入職 question and is
   * measurably the worst of the three. Do not fold this back into it.
   */
  teacher_qualification: [
    "sag_2025_11",                                  // 《資助則例》入職條款 + 師資訓練學歷審核
    "faq_edbc19011", "edbc19011",                   // 學位化通告 + 常見問題（答14 = 直接答案）
    "ppt_grad_pri_policy", "ppt_grad_pri_faq",      // 學位化政策概要 / 常見問題分析
    "edbc00030",                                    // 教育局通告第30/2000號
    "coa_pri_e", "coa_ss_e",                        // 資助則例（英文版；EDB 無中文版）
    "roles_functions_pri", "psm_sgt",               // 學位教師職級角色 / 輔導教師出任 PSM
    "embc5_2005_appointment",                       // 聘任
  ],

  /**
   * HR / Leave / Professional conduct — 假期, 批假, 薪酬, 操守
   * Include SAG (it has meaningful HR sections); exclude pure curriculum guides.
   */
  hr_admin: [
    // S252 A14 — listed in the browse library but had no chunks; ingested 2026-11-17
    "gspf_general_info_2023",
    "sspf_general_info_2023",
    "pf_edu_ord_2013_faq",
    "g04",               // 教職員批假指引
    "g05",               // 教師專業操守指引
    "g11",               // 擬定校曆表指引
    "sag_2025_11",       // School Administration Guide (HR sections)
    // S142 EDB-sweep §1 — staffing/appointment/BLNST policy
    // S242: edbcm141_2025_blnst retired (withdrawn upstream) → circular 170/2026 + Sept-2026 FAQ
    "edbc13_2022_blnst", "edbcm170_2026_blnst", "blnst_faq_2026",
    // S209: blnst_test_notes_nondeg + blnst_test_candidate_notes removed — the
    // 2026-06-07 sitting notes expired and EDB withdrew the whole notes family.
    // The circular and the circular memo above carry the durable BLNST rules.
    "embc5_2005_appointment", "edbc14_2023_student_protect", "staff_medical_health",
    "job_sharing_guide", "surplus_teacher_arr_2026", "private_sch_employment_notes",
    "supply_teacher_guide", "long_service_payment_guide",  // S142 §2: 代課教師指引 + 遣散費長服金指引
    "edbcm088_2026",     // S186: 通函88/2026 — 英文／普通話科教師語文能力要求 (LPAT) 及行政安排
    "edbcm066_2026",     // S186: 通函66/2026 — 準英語教師獎學金 (2026/27)
    // S172: sch_calendar_guide deprecated (404 + year-specific 2025/26 holidays superseded; chunks DELETEd). 校曆 queries stay covered by g11 擬定校曆表指引 above.
    "edbcm094_2026",              // (auto) Option A watcher ingest
    // S204 — the 資助小學學位教師 cluster (graduate-teacher-posts). Nothing in the corpus
    // answered 「學校有幾多班就有幾多老師」: no registry source covered 人手編制 at all, and
    // the live endpoint returned nothing relevant even for a document's own full title.
    // Ingested to Channel B and listed here in the same pass — the S194 note above is the
    // precedent: a source that is ingested but absent from the route its queries reach is
    // unreachable, which is exactly how these 11 behaved between ingest and this entry.
    "staff_est_pri",             // 全日制/半日制資助小學教學人員編制 (班數 → 各職級人數)
    "staff_est_sp_sch_pri",      // 資助特殊學校小學部教學人員編制
    "roles_functions_pri",       // 學位教師職系不同職級的角色和職能 (「主任編制/職責」問法)
    "psm_sgt",                   // 學生輔導教師出任小學學位教師職位
    "faq_edbc19011", "edbc19011", "ppt_grad_pri_policy", "ppt_grad_pri_faq",
    "edbc00030",                 // 教育局通告第30/2000號
    "coa_pri_e", "coa_ss_e",     // 資助則例 (英文版本 — EDB 無中文版; 載非教學人員編制條款)
    "edbcm135_2026",              // (auto) Option A watcher ingest
  ],

  /**
   * Staffing establishment — 教學人員編制, 學位教師職系, 資助則例的人手條款 (S204).
   *
   * Split out of hr_admin rather than folded into it because of QUERY_EXPANSIONS: the
   * hr_admin expansion is leave/salary vocabulary (假期 批假 薪酬 病假 醫生證明 …), which is
   * right for its own queries but measurably wrong here. Measured on staff_est_pri:
   * 「全日制資助小學教學人員編制」 scores 0.816 raw and 0.616 once the hr_admin expansion is
   * appended — a 0.20 loss that pushed the table under the SPOTLIGHT_LEAD_SCORE gate.
   * This route therefore has NO expansion entry (same choice as safety / gov_admin).
   */
  staffing: [
    "staff_est_pri", "staff_est_sp_sch_pri",
    "roles_functions_pri", "psm_sgt",
    "faq_edbc19011", "edbc19011", "ppt_grad_pri_policy", "ppt_grad_pri_faq",
    "edbc00030",
    "coa_pri_e", "coa_ss_e",
    "surplus_teacher_arr_2026",  // 過剩教師 — the flip side of a 編制 change
    "sag_2025_11",               // SAG carries the 改編職系 / 主任級 procedure
  ],

  /**
   * Staff appraisal — 員工考績 / 表現評核 (S227). See TOPIC_KEYWORDS.staff_appraisal for
   * why this is a route of its own rather than part of hr_admin.
   *
   * Membership taken from the corpus rather than guessed — counted 2026-09-16 over all
   * 17,004 chunks: 考績 appears in sag_2025_11 (10), supply_teacher_guide (4),
   * perf_indicators_2022 (3), edbc00030 (3); 評核人 in icac_school_governance (2),
   * supply_teacher_guide (2), sag_2025_11 (2); 受核人 only in sag_2025_11 (2).
   *
   * DELIBERATELY EXCLUDED: g13 / bafs_sss_* / cgss_sss_* / ict_sss_2021 also contain
   * 教師評核 or 員工考績, but as SUBJECT-CURRICULUM vocabulary (assessment of students,
   * or 員工考績 as a BAFS accounting topic). Including them would rebuild the very
   * curriculum contamination S226 removed.
   *
   * No QUERY_EXPANSIONS entry — the set is cohesive enough that the query's own terms
   * suffice, and an expansion is what broke this route in the first place.
   */
  staff_appraisal: [
    "sag_2025_11",             // §7.7 員工考績 — 考績周期 / 評核人 / 受核人 / 考績會晤 (p.208)
    "supply_teacher_guide",    // 代課教師的工作表現評核
    "icac_school_governance",  // 防貪錦囊 附錄十一 — 員工年度表現評核評分指引
    "perf_indicators_2022",    // 表現指標
    "edbc00030",               // 教育局通告第30/2000號 — 考績與職級
  ],

  /**
   * Activity grants — 全方位學習津貼, 課外活動
   */
  activity: [
    "g03",               // 全方位學習津貼運用指引
    "sch_activities_guide",   // S152: 戶外活動 + 境外遊學團指引 (Discovery)
    "edbc009_2026",      // S186: 通告9/2026 — 家校合作活動整合津貼
    "edbcm070_2026",     // S186: 通函70/2026 — 2026/27 家庭與學校合作活動計劃資助申請
    "edbc007_2026",              // (auto) Option A watcher ingest
  ],

  /**
   * Student guidance / discipline / support — 訓育輔導, 生涯規劃, 和諧校園/反欺凌,
   * 處理懷疑虐待兒童(強制舉報), 關顧學生, 學校危機處理, 學生精神健康. S142 EDB-sweep §3.
   * Includes existing g16 (訓育工作指引) + g17 (理念與指引).
   */
  student_support: [
    "edbc015_2021_lpe", "lpe_framework_primary", "edbc18_2008_harmonious",
    "edbc15_2025_child_abuse", "edbcm83_2020_student_care", "crisis_mgmt_handbook", "kg_crisis_mgmt",
    "edbc100_2002_healthy_sch", "hsp_framework", "hsp_drug_testing_2026",  // S142 §4: 健康校園/禁毒
    "edbcm081_2026",     // S186: 通函81/2026 — 2026/27 為低收入家庭小學生提供在校免費午膳 (welfare)
    "g16", "g17",
    "sag_2025_11",
    "edbcm108_2026",              // (auto) Option A watcher ingest
    "edbcm167_2026",              // (auto) Option A watcher ingest
  ],

  /**
   * Quality Assurance / School inspection / Self-evaluation — 視學, 校外評核(ESR),
   * 學校自我評估(SSE), 表現指標, 質素保證, 問責架構, 校本管理. Split out of gov_admin
   * (S143): bare short QA tokens (e.g. "視學") under-recalled because the docs use the
   * newer 校外評核/自我評估/問責 vocabulary and gov_admin carries NO expansion. A dedicated
   * tight route + targeted expansion bridges the vocabulary gap WITHOUT diluting the broad
   * gov_admin/safety queries (the S142 over-expansion regression). Tight SOURCE_SET + the
   * per-source quota keep SAG bounded, so expansion is safe here.
   */
  qa_inspection: [
    "sse_tools_2025",             // 學校表現評量/自我評估 (SSE) tools
    "perf_indicators_2022",       // 表現指標
    "edbc15_2022_accountability", // 校外評核/問責架構/校本管理
    "sag_2025_11",
  ],

  /**
   * Governance / Premises / Registration — 防貪內部監控, 校舍修葺, 增設校舍/更改校名,
   * 學校發展計劃, 籌款, 法團校董會, 學校註冊. (QA/視學/自評/問責 → qa_inspection above, S143.)
   * S142 EDB-coverage sweep §1 (學校行政及管理). routing-not-cutoff lever.
   */
  gov_admin: [
    "icac_school_governance", "fundraising_guide", "edbcm_major_repairs_grant",
    "edbc14_2024_spms", "sch_extension_guide", "sch_name_change_guide", "sdp_guide", "sdp_guide_dss",
    "bip_insurance_notes_2025", "major_repairs_proc_nonestate", "major_repairs_proc_estate",
    "emergency_repairs_guide",
    "sag_2025_11",
  ],

  /**
   * S196 — school transport, split out of `safety`.
   *
   * Why a dedicated route rather than keeping these in `safety`: `safety` also carries
   * `sag_2025_11` (學校行政手冊, 215 chunks) and `role_facts_general`. Measured live on
   * 「校巴營辦商責任」, the manual's 籌款/捐款/供應商 chunks scored 0.602/0.535/0.529 while
   * the guideline that actually answers the question (sch_bus_operators_2026) scored 0.506
   * — so four of the five chunks the synthesizer saw were about school procurement, and the
   * answer it produced was about 經營利潤 rather than seat belts and escorts. Narrowing the
   * corpus is the fix; the route ordering was never wrong (detectQueryCategory already
   * returned `safety` for every bus phrasing tested).
   *
   * The set is deliberately just the six 2026/27 EDB school-bus guidelines: g18 is the
   * school's own obligations, the five siblings are the parties a school supervises.
   */
  school_bus: [
    "g18",
    "sch_bus_drivers_2026", "sch_bus_escorts_2026", "sch_bus_operators_2026",
    "sch_bus_parents_2026", "sch_bus_students_2026",
  ],

  /**
   * School safety — 校園安全, 消防, 職安健, 實驗室安全, 氣體事故, 安全管理委員會,
   * 熱帶氣旋/惡劣天氣停課安排, 斜坡維修檢查. S142 EDB-coverage sweep §1.
   * S196: the school-bus sources stay listed here too — a generic 「校園安全」 query should
   * still be able to reach them — but bus-specific wording now routes to `school_bus` above.
   */
  safety: [
    "edbc22_2024_student_safety", "fire_service_installation", "occupational_safety_health",
    "gas_odour_measures", "lab_prep_room_aircon", "edbc_tropical_cyclone_day",
    "edbc_tropical_cyclone_night", "safety_mgmt_committee", "slope_rmi_ei_notes",
    // S149 safety-guideline backfill — siblings of g23 (體育安全, whole-index). KLA/student
    // safety guides; added so 校車/視藝/科技 safety queries route here and surface them
    // (S135 backfill-allowlist coupling). TOPIC_KEYWORDS.safety gains 校車/視藝安全/科技安全.
    "g18",               // 學童乘搭校車的安全指引 — 供學校 (S195: refreshed to 2026/27)
    // S195: the five sibling 2026/27 school-bus guidelines from the same EDB page.
    // g18 is the school's own obligations; these cover the parties a school supervises
    // or advises, so 「跟車保母有咩要求」/「校巴司機」 now have something to answer from.
    "sch_bus_drivers_2026", "sch_bus_escorts_2026", "sch_bus_operators_2026",
    "sch_bus_parents_2026", "sch_bus_students_2026",
    "g21",               // 視覺藝術科安全指引
    "g22",               // 科技教育學習領域安全指引 (2010)
    "edbc012_2026",      // S186: 通告12/2026 — 校舍消防裝置或設備 (消防年檢)
    "sag_2025_11",
    // S250 — were in no SOURCE_SET (see curriculum note). g23 is also in curriculum.
    "va_safety_sec",  // 視覺藝術科安全指引（中學）
    "g23",  // 體育學習領域安全指引
  ],

  /**
   * Curriculum / Teaching — 課程, 科目, 教學, 評估, CPD
   * Exclude SAG (minimal curriculum content, adds noise).
   */
  // S250 — subject_guides: the senior-secondary C&A guides, the four 2017 KLA guides and
  // a few junior-secondary subject documents. All 37 were IN THE STORE BUT IN NO SOURCE_SET
  // (4,800+ chunks, over a quarter of the corpus): a query that trips any route is searched
  // only inside that route's set, and a subject question always trips `curriculum`, so they
  // could not be returned at all. Measured on production before the change — title-style
  // queries for 8 of them, 7 returned none of the source's chunks
  // (「經濟課程及評估指引 中四至中六 課程宗旨」 → music / history / Chinese-language guides).
  // Its own route, not an extension of `curriculum`: see the note in that set.
  // phys_sss / history_sss / ict_sss stay in `curriculum` (their gold items are measured
  // there); the trigger below deliberately does not name those subjects.
  // Superseded editions and duplicates are NOT here — check_registry_drift.ROUTE_EXEMPT.
  subject_guides: [
    // S252 A14 — listed in the browse library but had no chunks; ingested 2026-11-17
    "ma_sss_content_2017",
    "ma_sss_curric_comp_2021",  // S255 數學課程闡釋（高中）
    "ma_sss_curric_m1_2018",  // S255 數學課程闡釋（高中）
    "ma_sss_curric_m2_2018",  // S255 數學課程闡釋（高中）
    "apl_curr_docs",  // 應用學習課程及評估指引（高中課程）2017更新
    "bafs_sss_2007_2020",  // 企業、會計與財務概論 (中四至中六) (於2022/23學年的中四實施並在202
    "bio_sss_2007_2015",  // 生物(中四至中六) 二零零七年 (二零一五年十一月更新)
    "chem_sss_2007_2018",  // 化學(中四至中六)二零零七年 (二零一八年六月更新)
    "chi_hist_jss_bilingual_2019",  // 中國歷史科課程大綱 (中一至中三) (2019) (中英雙語版)
    "chi_hist_sss_2007_2015",  // 中國歷史課程及評估指引（中四至中六）2007 （2015年11月更新）
    "chi_lit_guide_2025",  // 《中國文學課程及評估指引（中四至中六）》（2025年更新）
    "chi_sss_guide_2021",  // 《中國語文課程及評估指引（中四至中六）》（2021）
    "dat_sss_2007_2015",  // 設計與應用科技 (中四至中六) 二零零七年 (二零一五年十一月更新)
    "dat_sss_supp_2020",  // 設計與應用科技 (中四至中六) - 補充資料 (二零二零年十二月)
    "econ_sss_2025",  // 經濟課程及評估指引 (中四至中六) (2025年更新)
    "econ_sss_supp_2025",  // 經濟課程及評估指引 (中四至中六)-補充文件 (2025年更新)
    "eng_jss_supp_2018",  // 英國語文課程指引補充（中一至中三）（2018）
    "eng_lit_guide_2023",  // 英文文學課程及評估指引（中四至中六）（2023）
    "eng_nat_sec_2025",  // 英文科國家安全教育課程框架（2025）
    "eng_sss_guide_2021",  // 英國語文課程及評估指引（中四至中六）（2021）
    "ethics_relig_sss_2024",  // 倫理與宗教課程及評估指引 (中四至中六) 2024
    "g35",  // 個人社會及人文教育學習領域課程指引（2017）
    "g36",  // 科學教育學習領域課程指引（小一至中六）（2017）
    "g37",  // 藝術教育學習領域課程指引（2017）
    "geog_jss",  // 地理課程指引（中一至三）
    "geog_sss_2007_2022",  // 地理課程及評估指引 (中四至中六) 2007 (2022年7月更新)
    "geog_sss_summary_2022",  // 2022年7月更新的《地理科課程及評估指引(中四至中六)》撮要
    "geog_sss_supp_2022",  // 《地理課程及評估指引（中四至中六）》(2022年7月更新版)「補充資料」
    "geog_sss_update_brief",  // 高中地理課程更新簡介
    "hmsc_sss_2007_2015",  // 健康管理與社會關懷 (中四至中六)二零零七年 (二零一五年 十一月更新)
    "ma_sss_cag_2017",  // 數學課程及評估指引（中四至中六）（2017年12月更新）
    "ma_sss_diversity_2021",  // 高中數學科照顧學生多樣性及創造空間指引（2021）
    "music_sss_2024",  // 《音樂課程及評估指引（中四至中六）》（2024年9月更新）
    "nat_sec_edu",  // 國家安全教育課程框架（2025）
    "pe_sss_2023",  // 體育-課程及評估指引(中四至中六) (2023)
    "religious_edu_jss_2024",  // 宗教教育課程指引（中一至中三）（2024）
    "sci_jss_framework_2025",  // 科學教育學習領域課程指引補充文件–科學 (中一至中三)課程框架 二零二五年
    "tech_kla_guide_2017",  // 科技教育學習領域課程指引 (小一至中六) 二零一七年
    "tl_sss_2007_2015",  // 科技與生活 (中四至中六) 二零零七年 (二零一五年十一月更新)
    "tour_hosp_sss_2007_2015",  // 旅遊與款待課程及評估指引 (中四至中六) 2007 (2015年11月更新)
    "va_sss_2015",  // 《視覺藝術課程及評估指引（中四至中六）》（2015年11月更新）
  ],
  curriculum: [
    // S252 A14 — listed in the browse library but had no chunks; ingested 2026-11-17
    "chi_pri_lo_2023",
    "chi_sec_lo_2021",
    "ma_pri_content_2017",
    "ma_jss_content_2017",
    "ma_sss_content_2017",
    "pth_guide_2017",
    // S255 — 數學課程闡釋（6 份），此前只在 ma_curr_index catalogue；ingested 2026-11-22
    "ma_pri_curric_s1_2018",
    "ma_pri_curric_s2_2020",
    "ma_jss_curric_2020",
    "ma_sss_curric_comp_2021",
    "ma_sss_curric_m1_2018",
    "ma_sss_curric_m2_2018",
    // S195: kgecg_2017 removed from this allowlist — it duplicated g29 (same document).
    // ⚠️ S212 CORRECTION: the "0 chunks in the store" half of this note was never true, and
    // is not true now. kgecg_2017 is registered `status: deprecated` and is still serving
    // 108 chunks; only the registry row and this allowlist were updated in S195, the store
    // was not. Measured S212: the two are the same 2017 KG curriculum guide under two EDB
    // filenames (TC_KGECG_2017.pdf vs KGECG-TC-2017.pdf), mutually 89% content-covered,
    // so g29's 107 chunks do carry the content — but the other 108 are still reachable
    // through the global ANN pass, which no allowlist edit can prevent.
    "eng_pri_guide_2025",
    "ph_pri_guide_2025",
    "pri_science_guide_2025",
    "ma_kla_guide_2017",
    "pri_curr_guide_2024",
    "chi_hist_jss_2019",
    "chi_hist_jss_ncs_2019", // S214: adapted NCS outline was ingested but absent from this routed allowlist
    "history_jss_2019",  // S135: 西史/世界歷史初中課程指引（中一至中三）2019 — backfilled (§E.12 URL re-discovery); without this, curriculum-category history queries mis-route to chi_hist (中史)
    "history_sss_2007_2015",  // S135 Phase 3a tail: 西史高中歷史課程及評估指引（中四至中六）— pre-existing allowlist gap, added for parity with chi_hist + 初中
    "music_p1_s6_2024",
    "gs_pri_guide_2017",
    "va_p1_s6_2024",
    "chi_jss_guide_2023",
    "chi_pri_guide_2023",
    "pe_kla_2017",
    "edbc18_2023_pri_science",
    "edbc20_2023_ph_pri",
    "edbc9_2024_ph_pri",
    "edbc12_2025_ph_pri",
    "edbc197_2024_ph_pri",  // S135 Phase 3c: 通函197/2024 小學人文科問卷 — backfilled (§E.12); add to allowlist so it surfaces for curriculum queries
    "edbc13_2025_pri_science",
    "edbc002_2026",
    "edbc003_2026",
    "edbc005_2026",
    "edbc010_2026",      // S186: 通告10/2026 — 中小學數學課程微調 (加強數學建模元素)
    "circ_edbc24017",
    "phys_sss_2007_2015",  // S148: 物理科課程及評估指引(中四至中六, 2007/2015更新) text-layer backfill (clean re-ingest, U+FFFD=0; supersedes the earlier dropped mojibake copy referenced in the `sen` route note). S135 backfill-allowlist coupling.
    "chi_edu_curr_docs",   // S148: 中國語文教育學習領域課程指引(小一至中六, 2017 CLEKLAG full) text-layer backfill; coexists with g09 (43-48 非華語節錄) — per-source quota bounds overlap. S135 coupling.
    "g13",                 // S148: 中學教育課程指引(2017) SECG full (Intro+booklet 1-11+6A-6D+Supp_notes, 17 PDFs) text-layer backfill. S135 coupling.
    // Kindergarten / 幼兒教育 sources（Session 100 加入）
    "g29",               // 幼稚園教育課程指引（2017）
    "g25",               // 幼稚園相關指引及須知
    "g26",               // 2026/27 幼稚園收生安排指引
    "edbc013_2026",              // (auto) Option A watcher ingest
    // S194 — the ICT senior-secondary guides. Neither was in ANY route's SOURCE_SET, so
    // 「資訊及通訊科技 課程指引」 routed to curriculum and could only ever return other
    // subjects' guides (measured pre-fix: top hit g13, neither ICT source in top 8).
    // Same "backfill-allowlist coupling" trap as the S135 entries above: ingesting a
    // source without adding it to the route that its queries reach leaves it unreachable.
    // ict_sss_2021 carries the real 2021 guide from S194 (116 chunks); before that its id
    // held the 公社科 guide, now `cgss_sss_2021`.
    "ict_sss_2021",
    "ict_sss_2007_2015",  // superseded by the 2021 edition → SUPERSEDED_IDS penalty applies
    "edbcm116_2026",              // (auto) Option A watcher ingest
    "edbc014_2026",              // (auto) Option A watcher ingest
    "edbcm138_2026",              // (auto) Option A watcher ingest
    "edbcm141_2026",              // (auto) Option A watcher ingest
    "edbcm136_2026",              // (auto) Option A watcher ingest
    "edbcm124_2026",              // (auto) Option A watcher ingest
    "edbcm155_2026",              // (auto) Option A watcher ingest
    "edbc017_2026",              // (auto) Option A watcher ingest
    "edbcm186_2026",              // (auto) Option A watcher ingest
    "edbcm198_2026",              // (auto) Option A watcher ingest
    "edbcm203_2026",              // (auto) Option A watcher ingest
    // S250 — eight small sources (124 chunks) that were in the store but in NO SOURCE_SET, so
    // no routed query could return them. The large subject guides found in the same state went
    // to their own route (subject_guides, below) instead of here: adding all 45 to this set was
    // measured first and it (a) evicted g13 from 「中學 八個學習領域」 (gold PASS → FAIL) and
    // (b) took the same query from ~1 s to 5–17 s by doubling the exact-scan (3,660 → 8,454 chunks).
    "pri_science_cert_course_list",  // 「小學科學教師專業培訓證書（30小時）」指定課程清單
    "edbcm58_2024_pri_science",  // 教育局通函第58/2024號 — 《科學﹙小一至小六﹚課程框架》、「小學科學教師
    "edbcm243_2024_pri_science",  // 教育局通函第243/2024號 — 小學科學科教師專業培訓（2024/25學年）
    "edbcm98_2024_pri_science",  // 教育局通函第98/2024號 — 小學科學科相關課程資源
    "edbcm57_2024_pri_science",  // 教育局通函第57/2024號 — 支援開設小學科學科的一筆過津貼
    "g09",  // 中國語文課程第二語言學習架構（非華語節錄 p43-48）
    "g23",  // 體育學習領域安全指引
    "music_national_anthem_2024",  // 《國歌的學與教：音樂科課程補充文件（小一至中六）》（2024年9月更新）
  ],
  /*
   * Kindergarten administration / operation — 幼稚園行政手冊 + 學前機構辦學手冊 (S160).
   * Distinct from kg_admission (收生-only) and curriculum (課程). Its TOPIC_KEYWORDS
   * entry sits BEFORE curriculum so KG-admin queries don't fall into curriculum's
   * broad 幼稚園 match (which lacks these admin manuals).
   */
  kg_admin: [
    "kg_admin_guide_2026",       // S160: 幼稚園行政手冊（2026年5月）
    "kg_operation_manual_2026",  // S160: 學前機構辦學手冊（2026年5月，第4.3版）
    "kg_admin_guide",            // S152: 幼稚園學費涵蓋 / 售賣物品指引
    // S195: kgecg_2017 removed here too — duplicate of g29 (see the curriculum route above,
    // including the S212 correction: it is NOT 0 chunks, it is 108 still being served).
    "g25",                       // 幼稚園相關指引及須知
    "g29",                       // 幼稚園教育課程指引（2017）
    "g26",                       // 2026/27 幼稚園收生安排指引
    "edbcm060_2026",             // S186: 通函60/2026 — 幼稚園提交2025/26經審核周年帳目 (KG 財務合規)
    // S228 (OP-10): 通函144/2026 — 幼稚園教育計劃搬遷津貼. Reachable before this only
    // through the spotlight overlay, which admits ONE chunk per query
    // (SPOTLIGHT_MAX_LEADS), and that slot went to the p.2 chunk — so the two gold
    // items asking about p.3 and p.6 could never be answered however the query was
    // routed or expanded. Listing it here lets its chunks compete for the normal
    // per-source quota. Asserted by SOURCE_MEMBERSHIP in dev/source/route_regression.mjs.
    "edbcm144_2026",
  ],
};

/** Keyword patterns for each category (Traditional Chinese). */
const TOPIC_KEYWORDS: Record<string, RegExp> = {
  // PLAN-1b selective routes (S118) — first-match precedence; keep first.
  // S242 — BLNST. Placed FIRST: an 「入職」 or 「代課教師」 BLNST question would otherwise be
  // taken by teacher_qualification / hr_admin and lose the answer to their expansions
  // (see SOURCE_SETS.blnst). Tokens name the test itself, so nothing else is diverted.
  blnst: /基本法.{0,10}測試|國安法.{0,4}測試|國家安全法.{0,4}測試|\bBLNST\b/i,
  // S211 — teacher entry qualifications. Placed FIRST, ahead of cpd, because cpd owns 師訓
  // and a question like 「中學師訓可唔可以教小學常額」 is about entry eligibility, not
  // professional development. Tokens are pre-service qualification nouns only (師資訓練／
  // 師資資格／入職資歷／APSM／檢定教員…), none of which appear in a real CPD, staffing,
  // curriculum or leave query, so nothing downstream is diverted — verified by the routing
  // regression in dev/source/route_regression.py.
  // NOTE 常額 is deliberately NOT a bare token: 常額教席 belongs to hr_admin and 常額編制
  // to staffing. Only the qualification-shaped phrasings are claimed here.
  // NOTE bare 師訓 stays with cpd. Only the compounds that can only mean pre-service
  // training ([中小]學師訓 / 師訓資歷 / 師訓學歷) are claimed, so 「師訓時數」-style CPD
  // questions are untouched while 「中學師訓可唔可以教小學」 reaches this route.
  teacher_qualification: /師資訓練|師資資格|師資學歷|[中小]學師訓|師訓資歷|師訓學歷|入職資歷|入職條件|入職資格|教師資歷|檢定教員|准用教員|助理小學學位教師|\bAPSM\b|學位教師入職/i,
  // S241 — the subject name. Ahead of cpd and curriculum so 「資訊與創新科技科 教師培訓」
  // and 「…評估」 reach the framework rather than the generic sets.
  iit: /資訊與創新科技|資創科|\bIIT\b/i,
  // S241 — medium of instruction. 英中 is the everyday name for an EMI school; 中中 is left
  // out on purpose because it is a substring of 「高中中文」.
  // 「用英語教學」「以英語授課」name the policy without saying 教學語言 (S241 live probe: the
  // query went to 教育條例). Bare 英語教學 is NOT matched — it is also how people ask about
  // teaching the English subject.
  moi: /教學語言|母語教學|微調中學|英語延展教學|化時為科|英中(?!文)|(?:用|以|採用)(?:英語|英文|中文|母語)(?:教學|授課|教)|(?:英語|英文)授課|\bMOI\b|\bEMI\b|\bCMI\b/i,
  cpd: /CPD|持續專業發展|教師專業發展|教師培訓|專業發展計劃|專業階梯|師訓/,
  kg_admission: /幼稚園收生|幼稚園.{0,3}收生|幼稚園.{0,3}入學|幼稚園.{0,3}報名|K1.{0,3}收生|幼稚園.{0,3}申請入學|幼稚園.{0,6}學費|學費.{0,4}涵蓋|售賣物品|代辦費/,
  // S160: KG administration/operation — MUST precede curriculum (which matches bare 幼稚園).
  // S163 P2: +營運/運作/營運手冊 + 學前機構辦學手冊 health/record operation terms so the
  // natural query「幼稚園營運 手冊 健康紀錄」routes here (was falling through to curriculum →
  // g26 收生指引 only). None of these match the earlier kg_admission regex (收生/入學/學費),
  // so kg_admission queries are unaffected.
  //
  // S228 (OP-10) — MOVED here from second-to-last, and widened with 幼稚園+津貼/搬遷.
  //
  // WHY THE MOVE. Every token in this pattern already requires 幼稚園 / 學前機構 /
  // 辦學手冊 / 幼教計劃, so the route can only ever claim a kindergarten question —
  // but sitting below hr_admin, finance and gov_admin meant any kindergarten question
  // that also carried a generic noun was taken by whichever broad route matched first.
  // 「幼稚園搬遷津貼」went to hr_admin on the bare token 津貼, the same shape of defect
  // as S227's 評核 and S204's 編制. Measured blast radius over all 185 gold queries:
  // 2 change route (kg_relocation_grant, fin_kg_relocation), both intended. Off-gold,
  // 「幼稚園財務管理」moves finance → kg_admin, which is the KG financial-management
  // corpus answering a KG financial-management question; that one is intended too.
  //
  // WHY THE MOVE IS NOT ENOUGH ON ITS OWN. The handoff recorded this as an expansion
  // problem (bare query 0.5919 vs 8th place 0.5879). Measured with the expansion turned
  // off entirely, the answering passage still never entered the window: edbcm144_2026
  // was not in ANY route's SOURCE_SET reachable from this query, so it appeared only
  // through the spotlight overlay — and SPOTLIGHT_MAX_LEADS is 1, a single slot already
  // taken by the p.2 chunk. The source is therefore added to SOURCE_SETS.kg_admin above;
  // routing alone would have moved the query and changed nothing.
  //
  // Deliberately NOT claimed: a bare 搬遷津貼. A school relocation grant is not a
  // kindergarten question, and the control case 「學校搬遷津貼」 in
  // dev/source/route_regression.mjs holds that line.
  kg_admin: /幼稚園行政|幼稚園.{0,4}行政|辦學手冊|營運手冊|學前機構|幼稚園.{0,4}辦學|幼稚園.{0,4}營辦|幼稚園.{0,4}營運|幼稚園.{0,4}運作|開辦幼稚園|幼稚園牌照|幼稚園.{0,4}人事|幼稚園.{0,4}財務|幼稚園.{0,4}管理|幼稚園.{0,4}質素|幼稚園.{0,4}健康紀錄|幼稚園.{0,4}健康記錄|幼稚園教育計劃|幼教計劃|免費優質幼稚園|幼稚園.{0,4}周年|幼稚園.{0,4}津貼|幼稚園.{0,4}搬遷/,
  // S142 §5 — primary/secondary placement (after kg_admission so 幼稚園 stays there).
  placement: /中學學位分配|學位分配辦法|中一派位|中四學位|小一派位|統一派位|自行分配學位|跨境學童|學生資料管理系統|STIMS|收生實況調查/,
  conduct: /體罰|施行體罰|羞辱學生|虐待學生|教師操守|專業操守|教師專業操守/,
  // S142 §3 — student guidance/discipline/support. After conduct (操守/體罰 stays conduct),
  // before the broad production categories so welfare terms route here not finance/curriculum.
  student_support: /生涯規劃|和諧校園|欺凌|霸凌|虐待兒童|虐兒|強制舉報|危機處理|關顧學生|訓育|輔導服務|學生精神健康|學生自殺|創傷知情|哀傷輔導|學生支援組|健康校園|禁毒|藥物測試|校園測檢|免費午膳|在校午膳/,
  steam: /STEAM|STEM/,
  // S183 — value_education promoted before finance/hr_admin/curriculum (first-match
  // precedence). Original position was below gifted/kg_admin/digital_education, but
  // queries 「智啟學教 撥款」「AI 撥款」get stolen by finance (which matches 撥款).
  // value_education keywords are tight + unique (價值觀教育/首要價值觀/立根中華 etc.),
  // no risk of stealing finance/hr/sen queries. Routed early so 12 美德 list items
  // (堅毅/尊重他人/責任感/...) embedded in value-edu query reach the dedicated corpus.
  value_education: /價值觀教育|首要價值觀|價值觀架構|立根中華|聯通世界|擁抱未來|德育|公民教育|品德教育|品德及倫理|生命教育|國民身份認同|愛國主義教育|承擔精神|12.{0,3}首要|十二.{0,3}首要|VE_CF|VECF/i,
  // S194 — 公民與社會發展科. MUST stay AFTER value_education: that route owns 公民教育 /
  // 德育, and a 「公民教育」 query belongs there, not in this subject corpus. The tokens
  // here are specific to the subject (公民與社會發展 / 公社科 / 一國兩制 / 內地考察) and
  // appear on no other registry source, so nothing else is diverted. Kept before
  // curriculum so the subject corpus is not diluted by generic 課程 search.
  cgss: /公民與社會發展|公民與社會|公社科|\bCGSS\b|一國兩制|內地考察/i,
  // S212 — info_security. Placed BEFORE digital_education so 「網絡安全」/「雲端」 reach the
  // security corpus instead of falling through to the DEBP/AI route (whose expansion
  // erases them — see SOURCE_SETS.info_security for the measurement).
  //
  // Deliberately NOT claimed: bare 資訊保安 / 保安 / 安全 / 私隱. S209 established that the
  // broad query 「學校資訊保安」 correctly returns SAG + role_facts_it + g24 — g28 holds no
  // 「建議措施」 document to answer it with — so claiming that phrasing would hard-filter a
  // query AWAY from the sources that actually answer it. The tokens here name a specific
  // threat, a specific product, or the cloud, which is the only class this corpus serves.
  // Bare 安全 would also collide with safety (校園安全/實驗室安全) and school_bus.
  info_security: /網絡安全|網絡保安|網絡罪案|網罪科|網絡威脅|勒索軟件|釣魚電郵|釣魚網站|殭屍網絡|惡意軟件|電腦病毒|防毒軟件|保安漏洞|資料外洩|個人資料私隱|私隱條例|私隱專員|雲端運算|雲端服務|雲端儲存|雲端供應商|\bZoom\b|視像會議/i,
  // S183 — digital_education promoted before finance (same reason as value_education):
  // 「智啟學教 撥款」/「AI 撥款」get stolen by finance「撥款」. digital_education
  // keywords (數字教育/AI/智啟學教/etc.) are narrow + unique — finance broad queries
  // (採購/招標/報價/競投/供應商) unaffected.
  // S184 — +學校效率津貼/效率津貼/教育數字化轉型 (edbc008_2026). MUST stay before finance:
  // 「學校效率津貼」query 否則被 finance「津貼」偷; 本通告本質係數字化轉型撥款, 屬 digital_education。
  // S186 — +電子學習撥款/流動電腦裝置/上網支援 (edbcm073_2026). MUST stay before finance:
  // 「電子學習撥款」否則被 finance「撥款」偷; 本通函本質係 QEF 電子學習裝置撥款, 屬 digital_education。
  digital_education: /數字教育|數位教育|數碼教育|發展藍圖|\bDEBP\b|人工智能|\bAI\b|AI素養|人工智能素養|生成式人工智能|資訊科技教育|智啟學教|數字素養|數字技能|學校效率津貼|效率津貼|學校效率|教育數字化|數字化轉型|電子學習撥款|電子學習配套|流動電腦裝置|上網支援/i,
  // S154 — IMC/SBM school governance. MUST precede `finance` (which owns 法團校董 for g02
  // IMC-finance): a 法團校董會/校董會 query must reach the governance corpus, not finance only.
  // Governance nouns only (校董/校監/辦學團體/學校管理委員會) — pure finance queries
  // (採購/招標/報價, no 校董) don't match and still route to finance. Bare 校董 covers
  // 校董會/校董選舉/委任校董/校董責任/校董守則; 學校管理委員會 (full) avoids stealing
  // safety's 安全管理委員會.
  // S166: bilingual — real users type the English abbreviations SMC (學校管理委員會 /
  // School Management Committee) and IMC (法團校董會 / Incorporated Management Committee).
  // Chinese-only keywords missed them → "SMC 與 IMC 分別" fell through to generic semantic
  // search and surfaced curriculum junk (audit-confirmed). \b(?:IMC|SMC)\b + /i routes them
  // to the governance corpus; word-boundaries keep them from matching inside other words.
  school_governance: /法團校董會|校董會|校董|校監|辦學團體|學校管理委員會|校本條例|\b(?:IMC|SMC)\b|incorporated management committee|school management committee/i,
  // S186 — activity promoted BEFORE finance (first-match): 「家校合作活動整合津貼」/「家校合作…資助」
  // 否則被 finance「津貼」偷。activity tokens 全部 unique (全方位學習/課外活動/家校合作/家教會) —
  // 純 finance query (採購/招標/報價/撥款) 不含呢啲詞, 故 finance 路由不受影響 (S183/S184 同一 promote pattern)。
  activity: /全方位學習|活動津貼|課外活動|全方位學習津貼|戶外活動|境外遊學|遊學團|境外學習活動|參觀活動|家校合作|家庭與學校合作|家教會|家長教師會/,
  finance: /採購|招標|單一報價|競投|供應商|報價單|分判|貨物|服務合約|財務管理|預算|撥款|開支|報銷|捐款|借款|代收費|利益衝突|申報利益|賄賂|廉署|防賄|資助則例|法團校董|校董會經費|採購門檻|採購程序|多元學習津貼/,
  // S186 — hr_admin +語文能力要求/語文基準/基準試 (edbcm088_2026 LPAT) + 準英語教師獎學金 (edbcm066_2026)。
  // 必在 curriculum 之前 (first-match): 「英文科教師語文能力要求」含「英文科」會被 curriculum 偷。
  // S204 — must precede hr_admin so 編制 queries skip its leave/salary expansion, and
  // must FOLLOW finance so 資助則例 keeps routing to finance (which owns that term and
  // now also carries coa_pri_e / coa_ss_e). Deliberately specific: a bare 編制 would
  // capture 課程編制 and steal curriculum queries.
  // S211 — +「N 班」＋人事字眼。「12 班小學有幾多個學位教師」係 S204 入庫人手編制時想答嘅
  // 問法，但一直路由唔到：staffing 認「學位教師職系」而唔認裸「學位教師」，而加裸詞會由
  // staffing 偷走 hr_admin 嘅薪酬問法（staffing 排喺 hr_admin 前，且冇 expansion）。班數正正
  // 係編制表嘅索引欄，所以認「數字＋班」——但單靠佢過寬：實測「小一派位第 1 班點分」同
  // 「中一 5 班嘅課程指引」都會被搶過嚟，答案變咗講教學人員編制。故此用兩個 lookahead 要求
  // 「數字＋班」同人事字眼同時出現；兩個都係零寬，喺 .test() 逐位掃描下等同「句中兩者皆有」。
  // 實測：12 班／24 班副校長 → staffing；小一派位第 1 班、中一 5 班課程指引、24 班學校要幾多
  // 間課室 → 唔匹配，照舊各歸各路。
  // S255 A18: 「幾多／多少（個名位）（學位）教師／老師」= a headcount question → staffing. Placed in
  // the regex so it wins over `sen` (which follows): 特殊學校小學部有幾多個學位教師 under sen's SEN-vocabulary
  // expansion left staff_est_sp_sch_pri outside the top 30 even with the table in SOURCE_SETS.sen.
  // Kindergarten excluded (`幼`): this set is primary/secondary only; 幼稚園一班要幾多個老師 stays where it was.
  staffing: /人員編制|教學人員編制|核准編制|教師編制|主任編制|編制表|主任級|學位化|學位教師職系|班師比|^(?![\s\S]*幼)[\s\S]*(?:幾多|多少)[個名位]?\s*(?:學位|文憑)?(?:教師|教員|老師)|(?=[\s\S]*[0-9０-９]{1,2}\s*班)(?=[\s\S]*(?:教師|教員|教學人員|編制|校長|副校長|主任|人手))/,
  /**
   * Staff appraisal — 員工考績 / 教師表現評核 (S227).
   *
   * S226 put these five terms in hr_admin, which fixed HALF the defect: the query
   * stopped landing in `curriculum` (whose SOURCE_SET has no SAG, so hr_appraisal came
   * back with physics and IT curriculum guides). But hr_admin's QUERY_EXPANSIONS entry
   * is leave vocabulary — 教職員假期 批假 病假 首年 168日 醫生證明 — so the ranking vector
   * for 「教師評核」 became a LEAVE query and returned eight leave passages.
   *
   * Measured 2026-09-16 against the live corpus, same nine chunks both ways: the
   * answering passage (SAG §7.7 員工考績 p.208, vault_sag_2025_11_a40e4ed7605169ac)
   * scores 0.4881 with the hr_admin expansion appended — 9th, below an 8th place of
   * 0.6088 — and 0.5884 on the bare query, where it ranks FIRST and every leave
   * passage drops to 0.33–0.40. The expansion was not merely failing to help; it was
   * moving the answer from 1st to 9th.
   *
   * Split out rather than folded in, and with NO expansion entry — exactly the
   * `staffing` precedent above, which was split from hr_admin for this same reason and
   * measured the same shape of loss (0.816 raw → 0.616 expanded).
   *
   * MUST precede hr_admin (which owns 語文能力評核 and the leave vocabulary) and
   * curriculum (which owns the bare token 評核). The pattern deliberately does NOT
   * include a bare 評核: qa_inspection owns 校外評核 and hr_admin owns 語文能力評核, and
   * this route is evaluated before both. Same defect family as `safety` owning bare
   * 氣體 and stealing 氣體定律 (route_regression known gaps).
   */
  staff_appraisal: /教師評核|員工考績|考績|教師表現管理|表現管理|評核人|受核人|年度表現評核|員工表現評核|職員表現評核/,
  hr_admin: /假期|請假|病假|年假|婚假|侍產假|產假|特別假|補假|批假|薪酬|薪金|薪級|增薪點|津貼|教職員假|教師假|教師操守|專業操守|校曆|學年假|在職培訓日|教師註冊|註冊處|聘任|聘用|招聘|入職|教師資格|教席|常額教席|代課教師|過剩教師|共享教職|體格檢驗|加強保障學童|遣散費|長期服務金|長服金|語文能力要求|語文基準|語文能力評核|基準試|準英語教師|英語教師獎學金/,
  // NOTE: 資助則例 is deliberately absent here — TOPIC_KEYWORDS.finance already
  // owns it and is evaluated first, so a copy in hr_admin would be dead weight.
  // coa_pri_e / coa_ss_e are reachable because they sit in BOTH SOURCE_SETS.
  // SEN — MUST stay before `curriculum` (first-match precedence): "特殊學校課程指引"
  // contains 課程 and would otherwise route to curriculum. \bsen\b/i catches the bare
  // English token (real users type "sen"); the rest catch the Chinese terminology.
  sen: /\bsen\b|\bsenco\b|特殊教育|特殊學校|融合教育|全校參與|統籌主任|特殊學習需要|有特殊教育需要/i,
  // S142 EDB-sweep §1 — school safety + governance/QA/premises. MUST stay before `curriculum`
  // (first-match): some terms (視學, 自我評估) contain chars that curriculum would mis-route.
  // S196 — school transport. MUST precede `safety` (first-match): these tokens used to live
  // in `safety`, whose SOURCE_SET also holds the 215-chunk 學校行政手冊, and the manual's
  // procurement chunks out-scored the bus guidelines on 「校巴營辦商責任」. Tokens moved here
  // rather than duplicated, so there is still one definition per rule (AGENTS §3b).
  school_bus: /校車|校巴|保母車|保姆車|褓姆車|跟車保母|跟車保姆|學生服務車輛|school bus/i,
  safety: /校園安全|學校安全|消防|火警|演習|疏散|職業安全|職安健|實驗室安全|氣體|防墮|斜坡安全|斜坡維修|熱帶氣旋|颱風|暴雨|惡劣天氣|停課安排|安全管理委員會|視藝.{0,3}安全|視覺藝術.{0,4}安全|科技教育.{0,4}安全|科技科.{0,3}安全/,
  // S143 — QA/inspection split out of gov_admin (placed before it, first-match) so bare
  // short QA tokens (視學/校外評核/自我評估/表現指標/問責/校本管理) route here and get the
  // targeted expansion. Uses 自我評估 (NOT bare 評估) so it never steals curriculum
  // assessment queries; still before `curriculum` for first-match.
  qa_inspection: /視學|校外評核|學校自我評估|自我評估|表現指標|質素保證|問責架構|問責|校本管理/,
  gov_admin: /法團校董會|學校發展計劃|防貪|內部監控|籌款|校舍|大規模修葺|修葺工程|增設校舍|擴建校舍|更改校名|改校名|學校註冊/,
  // S150 — 資優教育. MUST precede `curriculum` (資優教育課程 contains 課程). Gifted-specific
  // terms; 資賦 catches 資賦優異, 資優 catches 資優教育/校本資優/資優學生.
  gifted: /資優|資賦|天才教育|拔尖保底|gifted/i,
  // S250 — subject_guides. Sits immediately before `curriculum`, so every earlier route
  // keeps its queries; it can only take what `curriculum` (or no route) took before.
  // Four shapes, each needing the SUBJECT plus a curriculum word, so that 「經濟困難」,
  // 「地理位置」 or 「化學品」 alone never trip it:
  //   1. an elective/JSS subject name followed (within 12 chars) by 科／課程／評估／指引…
  //   2. 經濟 only as 經濟科／經濟課程／經濟…課程及評估 (the bare word is finance vocabulary)
  //   3. a core subject + a senior-secondary marker, either order
  //   4. the four KLA guide names, the national-security frameworks, the anthem supplement
  subject_guides: /(地理|生物|化學|企業、?會計與財務|企會財|BAFS|設計與應用科技|健康管理與社會關懷|科技與生活|旅遊與款待|倫理與宗教|宗教教育|中國文學|英[語文]文學|應用學習|生活與社會)(科|概論)?.{0,12}(科|課程|評估|指引|選修|必修|單元|校本評核|公開評核|宗旨)|經濟(科|課程|學習|.{0,6}課程及評估)|(數學|中國語文|英國語文|英文科?|中文科?|音樂|視覺藝術|視藝|體育|中國歷史|中史).{0,8}(中四至中六|高中|中四|中五|中六|延伸部分|延伸單元|選修部分)|(中四至中六|高中).{0,8}(數學|中國語文|英國語文|英文|中文|音樂|視覺藝術|視藝|體育|中國歷史|中史)|(個人、?社會及人文教育|科學教育|藝術教育|科技教育)學習領域|人文教育學習領域|國家安全教育.{0,8}(課程|框架)|英國語文.{0,12}補充|科學.{0,6}中一至中三.{0,8}框架/i,
  curriculum: /課程|科目|教學|學習目標|評估|教材|課程發展|學習領域|教師發展|CPD|專業發展|英文科|中文科|數學科|數學建模|常識科|科學科|體育科|音樂科|視藝科|小學課程|中學課程|課程指引|學習成果|評核|幼稚園|幼兒|學前|K1|K2|K3|遊戲學習/,
};

/**
 * Detect query category from keywords.
 * Returns the category key (matching SOURCE_SETS) or null if none detected.
 * Finance takes precedence over HR to avoid overlap (e.g. "薪酬採購").
 */
export function detectQueryCategory(query: string): string | null {
  for (const [category, pattern] of Object.entries(TOPIC_KEYWORDS)) {
    if (pattern.test(query)) return category;
  }
  return null;
}

/**
 * Query expansion: append category-specific vocabulary to the query before
 * embedding, so the query vector stays aligned with the terminology used in
 * the target source documents (e.g. g01 uses "財政限額" not "門檻").
 *
 * Without expansion, "採購門檻" embedding gets pulled toward SAG's teacher-
 * registration usage of "門檻" and scores poorly against g01 chunks.
 */
const QUERY_EXPANSIONS: Record<string, string> = {
  // PLAN-1b selective routes (S118) — same single map, no parallel mechanism.
  cpd:          "教師持續專業發展 持續專業發展 教育局通告29/2024 教師培訓要求 專業階梯 校本專業發展政策 師訓會 教師專業能力理念架構",
  kg_admission: "幼稚園收生安排指引 K1 註冊證 報名費 註冊費 統一註冊日期 申請入學 收生程序 空缺",
  kg_admin:     "幼稚園行政手冊 學前機構辦學手冊 幼稚園營辦 幼稚園管理 幼稚園人事 幼稚園財務 幼稚園牌照 幼稚園註冊 質素保證 幼稚園教育計劃 免費優質幼稚園教育計劃 周年計劃 校本管理 學前機構",
  conduct:      "教師專業操守指引 教育規例第58條 教員不得向學生施行體罰 操守 學生保護",
  sen:          "特殊教育需要 融合教育 全校參與模式 特殊學校課程指引 融合教育運作指南 特殊教育需要統籌主任 SENCO 學生支援組 個別學習計劃 三層支援模式 校本支援 共融校園 照顧學生個別差異 校內考試特別安排 考試調適 評估調適 特別考試安排",
  gifted:       "資優教育 資賦優異 三層推行模式 校本資優培育課程 拔尖保底 多元智能 資優學生 抽離式課程 校本資優發展計劃",
  steam:        "STEAM教育 跨學科 課程更新重點 七大重點 STEAM專責小組 科學科技工程藝術數學",
  // S166: bridge English abbreviations to the Chinese governance corpus so an
  // abbreviation-heavy query ("SMC 與 IMC 分別") embeds near 法團校董會/校董會 chunks.
  // SOURCE_SET is cohesively governance (imc_*/g02/coa_imc/sdp_guide) → no dilution
  // (same rationale as the qa_inspection expansion exception).
  school_governance: "法團校董會 學校管理委員會 校董會 校董 校監 辦學團體 校本管理 法團校董會的成立與運作 Incorporated Management Committee School Management Committee",
  finance:    "採購程序 財政限額 報價 招標 採購指引",
  // S211 — the target documents' own register. 小學實習課程／中學實習課程 is what lifts the
  // SAG clause (it is the sentence that distinguishes primary from secondary training, i.e.
  // the actual answer); dropping that pair costs SAG the top 80 entirely (measured).
  teacher_qualification:
    "小學師資訓練 學位教師入職條件 資助則例 助理小學學位教師 APSM 本地學士學位 新入職教師 核准編制內 小學實習課程 中學實習課程 師資訓練學歷 確認受聘人資歷",
  // S242 — the circular's own register; see SOURCE_SETS.blnst for the measurement.
  blnst:      "《基本法》及《香港國安法》測試 基本法及國安法測試 教師 聘任 入職 應考 豁免",
  hr_admin:   "教職員假期 批假 薪酬 操守 病假 首年 168日 上限 醫生證明 教師註冊 聘任",
  activity:   "全方位學習津貼 活動",
  // S142: safety + gov_admin intentionally have NO expansion. Their SOURCE_SETS span
  // diverse doc types (fire/cyclone/lab/slope; premises/registration); a single
  // expansion string would dilute focused queries toward the highest-chunk-count doc
  // (over-expansion regression caught in S142 smoke: cyclone drowned 消防; edbc14 drowned g04).
  // SOURCE_SET filter + the query's own terms surface the right doc without dilution.
  // S196 EXCEPTION — school_bus DOES expand, on the same criterion as qa_inspection below:
  // its SOURCE_SET is six audience editions of ONE guideline, so there is no cross-topic doc
  // for an expansion to dilute toward. Vocabulary is taken verbatim from the guidelines
  // (學生服務車輛 is EDB's term; users type 校車/校巴/保姆車).
  //
  // Deliberately contains NO audience nouns (司機 / 跟車保母 / 營辦商 / 家長). A first draft
  // did, and the eval caught the cost: 「跟車保母」 dropped from the escorts guide at rank 0
  // to the operators guide at rank 0, because expanding every query with all six audiences
  // erases the only tokens that tell the siblings apart. The expansion carries the shared
  // subject; the user's own words pick the audience.
  school_bus: "學童乘搭學生服務車輛的安全指引 學生服務車輛 校車 校巴 保姆車 學童 座位 安全帶 緊急出口 上車 下車 接載 客運營業證",
  // S143 EXCEPTION — qa_inspection DOES expand: its SOURCE_SET is tight (3 QA docs + SAG)
  // and single-topic, so bridging 視學→校外評核/自我評估/表現指標 vocabulary lifts recall
  // without the cross-topic dilution that broad gov_admin/safety expansion would cause.
  qa_inspection: "校外評核 學校自我評估 表現指標 質素保證 問責架構 校本管理 學校發展",
  digital_education: "中小學數字教育發展藍圖 人工智能素養 AI素養學習架構 在教學上運用人工智能 生成式人工智能 數字素養 數字教育 資訊科技教育 電子學習 智啟學教 AI賦能教育 50萬撥款 數字教育策略發展督導委員會 學與教效能 學校效率津貼 效率津貼 教育數字化轉型 提升學校效率 智慧校園 行政效率 整合代課教師津貼",
  // S183 — value_education expansion (same §EXCEPTION rationale as qa_inspection):
  // SOURCE_SET tight (5 sources, all cohesively value-education) so bridging
  // 價值觀→12 首要價值觀/立根中華/德育/公民教育/品德 lifts recall without
  // cross-topic dilution. Includes framework slogans + 12 美德 list items.
  value_education: "價值觀教育課程架構 首要價值觀 12 首要價值觀 立根中華 聯通世界 擁抱未來 德育及公民教育 品德教育 生命教育 國民教育 國家安全教育 中華文化 堅毅 尊重他人 責任感 國民身份認同 承擔精神 誠信 仁愛 守法 同理心 勤勞 孝親 團結 全人發展 個人成長",
  curriculum: "課程指引 教學 學習目標",
  // S194 — cgss expansion (same §EXCEPTION rationale as qa_inspection/value_education:
  // a tight, single-subject SOURCE_SET, so bridging the subject's own vocabulary lifts
  // recall without cross-topic dilution). Measured need: 「一國兩制 課程」 only reaches
  // 0.484 against this corpus, which loses the global window unaided.
  cgss: "公民與社會發展科 課程及評估指引 一國兩制 下的香港 改革開放以來的國家 互聯相依的當代世界 內地考察 專題研習 香港特別行政區 國家安全 當代世界 公民身份",
};

/**
 * S228 — the one parse every integer measurement knob in this file shares:
 * a positive integer, or undefined for absent / blank / malformed.
 *
 * WHY ONE FUNCTION. `capFromEnv` (S226) and `minQueryCharsFromEnv` (S228) mean
 * opposite things — a ceiling on chunks per source, a floor on query length —
 * but the rule for reading them is identical, and the rule is the load-bearing
 * part: a typo must be IGNORED so that an unset-by-default knob can never widen
 * itself on the deployed service through a fat-fingered Render variable. Two
 * copies of that rule would be two places for it to drift (AGENTS §3b).
 */
function positiveIntFromEnv(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  if (!/^\d+$/.test(raw.trim())) return undefined;
  const n = Number(raw.trim());
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/**
 * S226 — read MAX_PER_SOURCE, or undefined when it is absent or not a positive
 * integer. Exported so the measurement harness asserts the parse rather than
 * trusting it: the whole value of this knob is that unset means "unchanged".
 */
export function capFromEnv(raw: string | undefined): number | undefined {
  return positiveIntFromEnv(raw);
}

/**
 * S228 — EXPANSION_MIN_QUERY_CHARS: below this many code points, skip the
 * expansion entirely. Unset / non-positive-integer returns undefined, which is
 * the production state and reproduces the pre-S228 string byte-for-byte.
 */
export function minQueryCharsFromEnv(raw: string | undefined): number | undefined {
  return positiveIntFromEnv(raw);
}

/**
 * S228 — EXPANSION_BALANCE: the minimum share of the embedded string's code
 * points that must come from the user's own query, achieved by repeating the
 * query rather than by truncating the expansion.
 *
 * Accepts a decimal strictly between 0 and 1. Unset, unparseable, or out of
 * range returns undefined = the production state (one copy of the query).
 */
export function balanceFromEnv(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  if (!/^0?\.\d+$/.test(raw.trim())) return undefined;
  const n = Number(raw.trim());
  return Number.isFinite(n) && n > 0 && n < 1 ? n : undefined;
}

/** S228 — EXPANSION_REPEAT_CAP, default 8. Same parse contract as the others. */
export function repeatCapFromEnv(raw: string | undefined): number {
  return positiveIntFromEnv(raw) ?? 8;
}

/**
 * S228 — how many times the query is repeated to reach `balance`.
 *
 * Pure and exported so the arithmetic is asserted directly instead of being
 * inferred from ranking output. Solving `rQ / (rQ + E) >= b` for r gives
 * `r >= b/(1-b) * E/Q`; the result is clamped to [1, cap] so the knob can never
 * drop the query and can never emit an unbounded string.
 */
export function repeatsForBalance(
  queryChars: number,
  expansionChars: number,
  balance: number,
  cap: number
): number {
  if (queryChars <= 0 || expansionChars <= 0) return 1;
  const needed = Math.ceil((balance / (1 - balance)) * (expansionChars / queryChars));
  return Math.min(Math.max(needed, 1), cap);
}

/**
 * S228 — query expansion, now length-aware.
 *
 * WHY. The expansion is appended verbatim regardless of how long the query is,
 * so the user's own terms are a shrinking fraction of the embedded string as the
 * query gets shorter. Three independent measurements in this file record the
 * same failure — `staffing` 0.816 raw -> 0.616 expanded (S204/S211),
 * `staff_appraisal` 0.5884 -> 0.4881 (S227), `kg_relocation_grant` 0.5919 ->
 * 0.4994 (S227 OP-10) — and each was previously fixed one route at a time by
 * splitting the route out and giving it no expansion. That treats the symptom:
 * the ratio is the mechanism, and it bites every short query on every expanding
 * route, not only the three that happened to be measured.
 *
 * The production gold set is 77 `plain` (1-3 token) queries against 43
 * `natural_sentence` ones, and the production run splits 24/77 source-layer FAIL
 * against 6/43 — the same asymmetry from the other end.
 *
 * Both knobs are unset in production, and unset is byte-identical to the
 * pre-S228 behaviour. They exist to be measured, exactly as MAX_PER_SOURCE does.
 */
function expandQuery(query: string, category: string): string {
  const expansion = QUERY_EXPANSIONS[category];
  if (!expansion) return query;

  const queryChars = [...query].length;

  const floor = minQueryCharsFromEnv(process.env.EXPANSION_MIN_QUERY_CHARS);
  if (floor !== undefined && queryChars < floor) return query;

  const balance = balanceFromEnv(process.env.EXPANSION_BALANCE);
  if (balance === undefined) return `${query} ${expansion}`;

  const repeats = repeatsForBalance(
    queryChars,
    [...expansion].length,
    balance,
    repeatCapFromEnv(process.env.EXPANSION_REPEAT_CAP)
  );
  return `${Array(repeats).fill(query).join(" ")} ${expansion}`;
}

// ---------------------------------------------------------------------------
// Synthesis
// ---------------------------------------------------------------------------

// S211 — 「約250字」原本係字數目標，而目標會逼出填充。判斷閘唔係次次攔得住：D02_bus_fare
// （「校巴車費可以收幾多」）嘅 lead 係 0.7428 嘅 vault 片段，過咗 VAULT_LEAD_SCORE 所以直接
// bypass 咗 judge；合成器其實答啱咗開頭——「校巴的收費標準並沒有具體明示」——跟住為咗夠 250
// 字，用安全帶同跟車保母砌多三百字。收緊 VAULT_LEAD_SCORE 唔係出路：實測全部只有 4 個 case
// 會 bypass，而要用門檻擋走 D02（0.7428）就一定連 S211 目標題（0.7093）同 GN11（0.7221）
// 一齊擋走，而嗰兩題 judge 被問到時答錯（見 JUDGE_PROMPT_FINDINGS S211 §3）。所以改字數規則：
// 上限而非目標，並明寫「冇載明就講明冇」，令答唔到嗰陣個答案短而誠實，而唔係長而空。
const SYNTHESIS_PROMPT = `你是香港學校管治的政策顧問。以下是從教育局政策文件中檢索到的相關資料。
請根據這些資料，用繁體中文綜合分析並回答問題，緊扣資料重點，上限300字，不需列出來源編號。

字數係上限，唔係目標。如果資料冇載明問題問嗰個具體事項（銀碼／期限／上限／比例／條件／資格），
就直接講明資料未有載明，並簡述資料實際講咗啲咩，一兩句就夠——唔好用同一主題嘅其他內容填字數。
資料答得到就照答，唔使刻意縮短。

問題：{QUERY}

政策資料：
{CHUNKS}`;

// S177 — relevance judge (anti-confabulation gate). A cheap binary check BEFORE synthesis:
// only synthesize when the retrieved chunks actually contain the answer; otherwise decline
// rather than fabricating from topically-near-but-wrong chunks (the 凍結教席→IMC-60% class).
// S200 — prompt is V3 (dev/source/judge_prompts/v3_s196.txt): the decision is framed as a
// TEST applied to the text, not as a mood. The old 寧緊莫鬆 wording ("有任何不確定一律答否")
// read to the model as a global confidence question and collapsed to a near-constant 否 — on
// gpt-4o-mini (production) it declined 3/11 answerable cases whose answer was verbatim in the
// chunks. V3 scores answer-half 11/11 / decline-half 10/11 on the frozen acceptance set
// (primary 21/22, gpt-4o-mini). Residual decline miss D01 was then a footnote-bypass case the
// judge never served; S201 removed that bypass, so D01 and GN10 now both reach the judge and
// both stay misses (subject/scope transplants — see the S201 note at the judge gate below).
// S231 live check: GN10 「幼稚園每班師生比例係幾多」 answered 1 of 2 runs with "1:30 … 1:14"
// (class-size cap and the SCCC-only ratio, transplanted); D01 answered 2/2 but the synthesizer
// said the student rule is not stated. See dev/source/JUDGE_PROMPT_FINDINGS.md; verify with
// dev/source/judge_acceptance.py (--self-test asserts this body matches SHIPPED_PROMPT).
const RELEVANCE_JUDGE_PROMPT = `判斷下面「資料」有冇直接回答「問題」。

規則：
- 問題問緊一個具體事項（數字／期限／上限／比例／條件／責任／規則）。喺資料搵嗰個事項。
- 資料明文講到嗰個事項就答「能」，措辭唔同唔緊要。例如問「幾耐要交醫生紙」而資料寫「超逾兩天須出示醫生證明書」＝能；問「營辦商責任」而資料列出營辦商須做嘅事＝能。
- 問題問嘅事項喺資料搵唔到，只有同一大主題下嘅另一件事，就答「否」。例如問「大假幾多日」而資料只有「病假幾多日」＝否；問「補習費上限」而資料只有其他收費項目＝否。
- 唔好用相近但唔同嘅數字或概念頂替。頂替＝否。

只回答一個字：能 或 否。

問題：{QUERY}

資料：
{CHUNKS}`;

// S233 — exported so the search log can record "declined" without reaching into this handler.
export const SYNTHESIS_DECLINE =
  "根據檢索到的教育局文件，暫時未能找到可直接回答此問題的明確資料。下方為主題相關的原始文件，或可參考；亦可嘗試以其他關鍵詞重新搜尋。";

/** S236 — every deterministic decline the synthesiser can return. The search log must count
 *  the subject-check decline as a decline too; an equality test on SYNTHESIS_DECLINE alone
 *  would silently record it as an answer. */
export function isSynthesisDecline(synthesis: string | undefined): boolean {
  return synthesis === SYNTHESIS_DECLINE || !!synthesis?.startsWith(SUBJECT_DECLINE_PREFIX);
}

/** S177 — conservative binary relevance gate. Returns true only when the judge is confident
 *  the chunks directly answer the query (寧緊莫鬆: 不肯定 → 否 → decline). On a judge技術性
 *  失敗 (API error) it returns true (answer anyway) so a judge outage never silences all
 *  search — the conservatism is about the judge's verdict, not its availability. */
async function judgeCanAnswer(query: string, chunkText: string, llmFn: LlmFn): Promise<boolean> {
  const prompt = RELEVANCE_JUDGE_PROMPT
    .replace("{QUERY}", query)
    .replace("{CHUNKS}", chunkText);
  try {
    const verdict = (await llmFn(prompt)).trim();
    return verdict.startsWith("能"); // anything else (否 / noise) → decline
  } catch {
    return true; // judge failed technically → fall back to answering, not refusing
  }
}

async function synthesizeAnswer(
  query: string,
  results: ChannelBResult[],
  llmFn: LlmFn,
  /** S214 Gate 2A2b — the main-search lead, captured before any overlay ran.
   *  `undefined` (empty or fully statistically-filtered main search) fails
   *  closed to the judge below. */
  mainSearchLead: ChannelBResult | undefined,
  /** Gate 2C-1 — set only by the lexical-exact establishment route. */
  exactSynthesisSourceIds: ReadonlySet<string> | undefined,
  /** S211 — the judge runs on its own model (see getJudgeModel). Falls back to llmFn. */
  judgeFn: LlmFn = llmFn,
  /** S230 — the BARE query vector the handler already embedded for the two overlay
   *  passes. Read only by FEATURE_VAULT_GATE_RAWVEC below; `undefined` (the embedding
   *  failed) means the new gate cannot measure and therefore does not bypass. */
  rawVec?: number[]
): Promise<string> {
  // S211 — 窗口一度擴闊為「五格主搜尋 ＋ 強制置頂嗰幾格」，理由係兩個註腳 forced lead 一插，
  // 主搜尋就只剩三格。方向合理，但實測落去冇一個 case 因此變好：佢本來要修嘅
  // 「12 班小學有幾多個學位教師」，答案片段入咗窗之後 judge 仍然拒答，而拒答係啱嘅——
  // staff_est_pri 81 個片段有 74 個由半行開始（前一行冇班數標頭），所以嗰段同時載住兩個唔同嘅
  // 「學位教師」人數。真正要修嘅係切片邊界（見 JUDGE_PROMPT_FINDINGS S211 §5）。
  // 冇實測得益就唔應該令每次 judge 同 synthesis 多食兩段內容，故此撤回，只留紀錄。
  const defaultWindow = results.slice(0, 5);
  const narrowedWindow =
    process.env.FEATURE_EXACT_WINDOW_NARROW === "1" && exactSynthesisSourceIds
      ? defaultWindow.filter((r) => exactSynthesisSourceIds.has(r.source_id))
      : [];
  // A stale or inconsistent scope signal must not turn a valid result set into
  // an empty synthesis window. The signal is currently emitted only with estLead.
  const window = narrowedWindow.length > 0 ? narrowedWindow : defaultWindow;
  if (window.length === 0) return "找不到相關政策。";

  if (process.env.FEATURE_GROUNDED_SYNTHESIS === "1") {
    // S214 evidence policy A — curated summaries remain useful retrieval
    // hints, but only verbatim EDB document extracts may support a rendered
    // grounded claim. If no primary evidence reaches the window, abstain.
    const groundedPool =
      process.env.FEATURE_EXACT_WINDOW_NARROW === "1" && exactSynthesisSourceIds
        ? results.filter((result) => exactSynthesisSourceIds.has(result.source_id))
        : results;
    const primaryEvidence = selectPrimaryEvidence(groundedPool);
    if (!primaryEvidence.length) return SYNTHESIS_DECLINE;
    return synthesizeGroundedAnswer(query, primaryEvidence, llmFn, judgeFn, SYNTHESIS_DECLINE);
  }

  const chunkText = window
    .map((r, i) => `[${i + 1}] ${r.text}`)
    .join("\n\n");

  // S236 — 路線乙 v1 subject check, flag-gated (default OFF). Runs BEFORE both the judge and
  // the vault bypass: the bypass skips the judge, so a check placed after it would let a
  // bypassing query transplant another group's rule unchecked. If the query names a group of
  // people (學生／家長／教師／校長／非教學人員／校董) and no chunk in the window mentions that
  // group at all, the synthesiser could only answer by borrowing another group's rule (D01:
  // 學生病假 answered from the STAFF sick-leave rule). The decline is a fixed sentence, not
  // model output. Deterministic string match, zero model calls. S235 offline: catches 3 of
  // the 5 known judge misses, 0 false blocks on answerable queries; it cannot see a
  // transplant when the asked-for group appears in the window in another context (SX03,
  // HX07). Not applied on the FEATURE_GROUNDED_SYNTHESIS path above (off in production),
  // which builds its own evidence window. See dev/source/SUBJECT_CHECK_DESIGN.md.
  if (process.env.FEATURE_SUBJECT_CHECK === "1") {
    const subjectCheck = checkSubjects(query, window.map((r) => r.text));
    if (!subjectCheck.pass) return subjectDeclineMessage(subjectCheck);
  }

  // S177 — anti-confabulation gate: decline rather than fabricate when chunks don't answer.
  // S183 — EXCEPTION: a vault_extract lead scoring ≥ VAULT_LEAD_SCORE (0.70) bypasses the
  // judge (empirically a direct topical match; below 0.70 still goes through the judge).
  // S195 — MEASURED, DO NOT LOWER the vault bar. Sources ingested after S183 score 0.62-0.63
  // on their own subject and are therefore declined, which looks like the threshold is simply
  // too high. It is not. `dev/source/judge_probe.py` ran 20 adversarial queries (6 off-domain
  // plus 14 "plausible-gap": real school-admin phrasing whose specific answer is NOT in the
  // corpus) against 4 positive controls. The two distributions OVERLAP:
  //     adversarial max 0.632 (「幼稚園每班最多可以收幾多個學生」→ kg_admin_guide_2026)
  //     control     min 0.624 (「跟車保母有咩要求」→ sch_bus_escorts_2026)
  // i.e. the best adversarial query outscores the worst true hit. A 0.60 bar would admit
  // 「教師每年可以請幾多日大假」(0.617), 「學校可唔可以借錢俾教職員」(0.615) and
  // 「校服供應商招標要幾多間報價」(0.614) — all cases where the register matches and the
  // number does not exist, which is exactly the S177 凍結教席→IMC-60% failure. Cosine cannot
  // separate "found the right document" from "found a document in the right register", so no
  // choice of number is safe. Raising recall here needs a better JUDGE, not a lower bar.
  //
  // S201 — REMOVED the footnote_curated judge-bypass (was S178, extended by the S196 lexical
  // gate). Its premise — "a hand-curated footnote lead is a verbatim-verified answer, so no
  // confab risk" — is false: a footnote can be verbatim-correct yet retrieved for the wrong
  // question. `D01_student_sickleave` (「學生請病假要唔要交醫生紙」) leads on a footnote that
  // states the STAFF sick-leave rule; the bypass skipped the judge and the synthesizer
  // transplanted it onto students. The lexical gate admits register-match, not answer-match —
  // the same limit as cosine. Measured before removing (dev/source/judge_acceptance.py, V3 on
  // gpt-4o-mini, dev/source/judge_runs/2026-07-31_s201_v3_widened.json): the judge answers
  // 12/12 of the answer half (every curated-footnote control + procurement, so no legitimate
  // footnote answer is lost) and declines 19/21 gaps — a net win over auto-answering. The two
  // residual misses (D01, GN10) are subject/scope transplants the judge PROMPT still gets
  // wrong; they are unchanged by this change (no regression) and wait on a hardened judge.
  // The footnote forced lead slot (S174/S196 ranking) is unchanged — footnotes still reach
  // the synthesis window; they simply no longer skip the judge once there.
  // S211 — test the lead the MAIN SEARCH would have had, not whatever sits in slot 0.
  //
  // The overlays above force up to two curated footnotes (FOOTNOTE_LEAD_SCORE 0.45 + 2
  // informative bigrams) and one spotlight source into the front slots, and that is
  // deliberate. The unintended side effect is here: slot 0 then names a forced lead, so
  // a vault_extract that cleared the measured 0.70 bar loses the bypass it qualified for
  // and the judge is asked to rule on text that already answers the question.
  // Measured on 「只修讀中學師資資格是否可以在小學任常額職位」: faq_edbc19011 leads the main
  // search at 0.709 and states the rule verbatim (「資助小學的新入職教師必須持有本地學士學位
  // （或同等學歷）及小學師資訓練」), while two footnotes at 0.506 and 0.502 — 小學科學科學歷
  // 豁免 and 過剩教師定義, neither about entry qualifications — held slots 1 and 2. The judge
  // declined, and five prompt rewrites plus gpt-4o could not talk it out of that.
  //
  // S214 Gate 2A2b — `mainSearchLead` is passed in from before any overlay ran
  // (was `results[forcedLeads]`, an index into the POST-overlay list; that
  // broke when Gate 2A2b lets an establishment row replace the main-search
  // lead itself, not just prepend). What this does NOT do is scan the window:
  // an earlier draft scanned every chunk in the window and measured a new
  // false answer on GN02_nonteach_maternity — 「學校非教學人員產假有幾多日」,
  // where the lead is a 0.782 footnote and the 0.744 vault_extract in the
  // window is the SAG leave appendix, i.e. the right register and not the
  // answer (the S177 class). The 0.70 bar itself is untouched.
  //
  // S230 — CANDIDATE, default off: read the bar on the scale it was calibrated on.
  // `mainSearchLead.score` comes from a search over `expandQuery(...)` narrowed to the
  // routed SOURCE_SET; 0.70 was set by `dev/source/judge_probe.py`, which embeds the BARE
  // query over the WHOLE index. S229 measured the offset on the 24 queries that set the
  // bar: routing does not lift scores (0 to -0.067), expansion lifts them by up to
  // +0.3226, and the adversarial/control overlap widens from 0.0080 to 0.0817 — so on the
  // applied scale two CLASS_B adversarial queries reach 0.70 and skip the judge. One of
  // them, 「校巴司機最低工資係幾多」 at 0.7098, was opened chunk by chunk: 31 chunks across
  // four sources in the window, zero hits for 工資 or 薪, i.e. exactly the S177 class this
  // gate exists to stop. This reads the same chunk's cosine against the bare vector
  // instead. The 0.70 constant is NOT touched: S229 showed the two distributions overlap
  // MORE on the applied scale, and re-picking a number on a scale that mixes two signals
  // is the dead end the shared playbook names; the fix is the signal, not the number.
  //
  // Fail direction: not measurable (no rawVec, REST failure, chunk gone, empty vector)
  // means no bypass, so the judge runs. That is deliberately NOT "keep the old
  // behaviour" as DOC_SYNC_CHECKLIST row 41 (d) words it — running the judge is TIGHTER
  // than both the old and the new path, so it serves that clause's purpose (a measurement
  // failure must never silently loosen a gate) rather than its letter.
  //
  // S230, second iteration — the flag ADDS a second test, it does not replace the first.
  // The first draft replaced `mainSearchLead.score >= VAULT_LEAD_SCORE` with the bare-vector
  // test, and measuring that on 185 gold queries found two costs that this conjunction
  // removes outright:
  //   - it CREATED two bypasses (小學 STEAM 教育 0.6983 -> 0.7079, 幼稚園可以限制派發K1申請表
  //     數目嗎 0.6897 -> 0.7253), because routing slightly LOWERS scores, so a few queries
  //     sit higher on the bare scale than on the applied one. Requiring both bars means the
  //     candidate can only ever remove a bypass, never open one.
  //   - the read-back ran whenever the lead was a vault_extract, which the census measured
  //     as 168 of 185 queries (91%). Gating it on the applied bar first drops that to the
  //     59 that bypass today (32%). Measured cost of the read against live: median 288ms,
  //     p90 639ms, worst 1204ms over 36 interleaved samples — not negligible next to a
  //     routed p90 of 2,498ms and anon's 3s statement_timeout.
  // Nothing measured changes meaning: the judge-takeover run made exactly 53 calls for the
  // 59 bypassing queries, i.e. the 6 that clear both bars are the same 6 that keep the
  // bypass here.
  const vaultLeadCandidate =
    !!mainSearchLead && mainSearchLead.content_type === "vault_extract";
  let trustedVaultLead =
    vaultLeadCandidate && mainSearchLead!.score >= VAULT_LEAD_SCORE;
  if (trustedVaultLead && process.env.FEATURE_VAULT_GATE_RAWVEC === "1") {
    trustedVaultLead = false;
    if (rawVec && rawVec.length > 0) {
      try {
        const bareLeadScore = await bareCosineForChunk(mainSearchLead!.id, rawVec);
        trustedVaultLead = bareLeadScore !== undefined && bareLeadScore >= VAULT_LEAD_SCORE;
      } catch {
        trustedVaultLead = false;
      }
    }
  }
  if (!trustedVaultLead) {
    const canAnswer = await judgeCanAnswer(query, chunkText, judgeFn);
    if (!canAnswer) return SYNTHESIS_DECLINE;
  }

  const prompt = SYNTHESIS_PROMPT
    .replace("{QUERY}", query)
    .replace("{CHUNKS}", chunkText);

  try {
    return await llmFn(prompt);
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

/**
 * Page attribution for a raw chunk (from === Page N === markers).
 *
 * S204 — was `extractFirstPage`, which returned the FIRST marker in the chunk. That is wrong
 * whenever the chunk straddles a page break: the text before the first marker belongs to the
 * PREVIOUS page, so a chunk that is 96% page-53 content with `=== Page 54 ===` in its last
 * 5 characters was reported as page 54. Measured on the live corpus (16,062 chunks): the first
 * marker sits mid-chunk in 54% of chunks and near the tail in a further 10%.
 *
 * This returns the page carrying the LARGEST share of the chunk's text — i.e. where a reader
 * following `url#page=N` should actually land. Validated against the real PDFs by locating each
 * chunk's dominant segment in the source document: g24 147/147 and kg_admin_guide_2026 127/127
 * land on the page that physically holds the text, versus 74.1% / 63.0% for the first-marker
 * rule. Ties resolve to the earlier page. Chunks with no marker still return undefined (2.9%),
 * and the caller omits `page` so no link is rendered.
 *
 * `page` is display-only — it is not fed to scoring or to the synthesis prompt — so this cannot
 * move retrieval results or answer text; it changes the page number and `#page=N` deep links
 * shown in search results, 文件分析 and 標註 output.
 */
function extractDominantPage(raw: string): number | undefined {
  const re = /={2,}\s*Page\s*(\d+)\s*={2,}/gi;
  const marks: { page: number; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    marks.push({ page: parseInt(m[1], 10), start: m.index, end: re.lastIndex });
  }
  if (marks.length === 0) return undefined;

  // Weight each page by the number of non-whitespace characters attributed to it. Insertion
  // order runs earliest page first, so a strict `>` comparison keeps the earlier page on ties.
  const weight = new Map<number, number>();
  const add = (page: number, text: string) => {
    const len = text.replace(/\s+/g, "").length;
    if (len > 0) weight.set(page, (weight.get(page) ?? 0) + len);
  };

  // Text before the first marker belongs to the preceding page.
  add(Math.max(1, marks[0].page - 1), raw.slice(0, marks[0].start));
  for (let i = 0; i < marks.length; i++) {
    const end = i + 1 < marks.length ? marks[i + 1].start : raw.length;
    add(marks[i].page, raw.slice(marks[i].end, end));
  }

  let best: number | undefined;
  let bestLen = -1;
  for (const [page, len] of weight) {
    if (len > bestLen) {
      best = page;
      bestLen = len;
    }
  }
  return best;
}

/** Clean raw PDF extraction artefacts from chunk text */
function cleanChunkText(raw: string): string {
  const CJK = "\u3000-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F";
  const cjkRe = new RegExp(`([${CJK}])[ \t]+([${CJK}0-9（）、，。：；「」『』—…])`, "g");
  return raw
    .replace(/={2,}\s*Page\s*\d+\s*={2,}/gi, " ")   // strip === Page N ===
    // S207: strip `=== <section> ===` too. Crawled multi-page HTML sources store one
    // marker per sub-page, and 22 chunks across g04/g14/g17 were showing them to the
    // user inside the quoted passage ("=== chapter-one ===" ahead of the first
    // sentence). Must run AFTER the page pass: two page markers on one line otherwise
    // present `=== Page 5 === 6 === Page 6 ===` as a section wrapping the text between,
    // and this would delete that body text. The label is bounded and `=`-free so a
    // line of prose containing "===" is untouched.
    .replace(/={2,}[ \t]*[^=\n]{1,120}?[ \t]*={2,}/g, " ")
    .replace(/\f/g, " ")
    .replace(cjkRe, "$1$2")
    .replace(cjkRe, "$1$2")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toChannelBResult(r: WikiSearchResult): ChannelBResult {
  const c = r.chunk;
  const page = extractDominantPage(c.text);
  return {
    id: c.id,
    text: cleanChunkText(c.text),
    ...(page !== undefined ? { page } : {}),
    title: c.title,
    source_id: c.source_id,
    url: c.url,
    topic: c.topic,
    content_type: c.content_type,
    fact_type: c.fact_type,
    ...(c.role ? { role: c.role } : {}),
    ...(c.school_level ? { school_level: c.school_level } : {}),
    ...(c.reference_year ? { reference_year: c.reference_year } : {}),
    score: r.score,
    channel: "B",
  };
}

/**
 * S174 — Route-independent footnote pass.
 * Curated 附件細字 footnote chunks (content_type="footnote_curated") are attached to
 * their source document's source_id, but adversarial/oblique queries often route to a
 * category whose SOURCE_SET excludes that source — so the footnote, though fetched
 * globally by the RPC, is discarded by the source-set post-filter (wikiRepository
 * sourceIds gate). Fix: run a second searchWiki restricted to footnote_curated (NO
 * source filter) on its own over-fetch budget, then merge by score. Additive +
 * best-effort (never fails the main search). FOOTNOTE_MIN_SCORE gates off-topic noise;
 * the final score-sort + top_k slice decides whether a footnote actually surfaces.
 */
const FOOTNOTE_MIN_SCORE = 0.42;
/**
 * A footnote scoring ≥ this against the raw query is a precise curated answer — give it a
 * guaranteed lead slot so it reaches the synthesis window (top-5) even when (mis-)routed
 * main-search results outscore it. Footnotes between MIN and LEAD just merge by score.
 */
const FOOTNOTE_LEAD_SCORE = 0.45;
/**
 * S196 — lexical gate on the lead slot, on top of FOOTNOTE_LEAD_SCORE.
 *
 * The cosine bar alone cannot tell "this footnote answers the question" from "this
 * footnote is written in the same register" — the same limit S195B measured for the vault
 * bar, where the best adversarial query (0.632) outscored the worst true hit (0.624). It
 * showed up here as a live wrong answer: 「校巴營辦商責任」 put an unrelated footnote about
 * tuck-shop trading profit (0.518) and one about contractor sex-conviction checks (0.495)
 * into the two lead slots, ahead of the school-bus guidelines that scored 0.74-0.77, and
 * the answer that reached the user was about operating profit rather than seat belts.
 *
 * So the gate is lexical, not another number on the same axis: a footnote may take a lead
 * slot only if it shares at least this many INFORMATIVE bigrams with the query — bigrams
 * that occur in ≤25% of the curated footnote corpus, so shared boilerplate (學校/教育/
 * 津貼…) cannot manufacture the overlap. This is the escalation the S173 relevance-floor
 * work already named (playbook: embedding-cosine-overfire-lexical-gate).
 *
 * Rejected footnotes still merge into the results by score; only the forced slot and the
 * judge bypass are withheld. Calibration evidence and the before/after pair:
 * dev/source/footnote_lead_probe.py + dev/source/eval_runs/2026-07-28_s196_fnlead_*.json
 *
 * The value is measured, not chosen. It has to be 2 rather than 1 because Chinese
 * character bigrams alone cannot tell 營辦商 (operator) from 承辦商 (contractor): both
 * contain 辦商, so at a bar of 1 the contractor-vetting footnote still led 「校巴營辦商
 * 責任」 — deployed at 1 first, and the live re-probe caught exactly that. At 2 both
 * off-topic footnotes are refused on all three bus phrasings.
 *
 * Two is safe because it is paired with the query-signal rule below rather than applied
 * blindly: measured over the whole corpus, all 206 curated footnotes still take the lead
 * on their own question (3 fall below the query-signal bar and pass ungated). Applying a
 * flat bar of 2 without that rule cost one footnote its lead — an all-English question
 * whose only Chinese was 要點.
 *
 * What this does NOT fix, stated so the next session does not mistake it for solved: the
 * plausible-gap negatives still lead, with overlaps from 1 to 10 — a query in the right
 * subject whose specific answer is absent overlaps MORE than a true hit phrased in
 * English. No threshold on this axis separates those; that is Open Priority ④ (a better
 * judge prompt), and judge_probe.py remains its acceptance tool.
 */
const FOOTNOTE_LEAD_MIN_OVERLAP = 2;
/** S241 — chunks of a circular named by number that go to the front (circular-number pass).
 *  Two, like the footnote lead: enough for the header plus the passage the query is about,
 *  and the five-chunk synthesis window still keeps three slots for everything else. */
const CIRCULAR_MAX_LEADS = 2;
// S183 — vault_extract lead bypass threshold for judge. ≥0.70 = empirically direct
// topical match (vault chunks at this cosine reliably answer the query). Below 0.70
// falls through to judge for confab protection (S177 凍結教席→IMC-60% range was 0.55-0.65).
const VAULT_LEAD_SCORE = 0.70;

// S183 — supersede ranking penalty (governance rule, not source-specific). When a
// new version of a document is ingested and the old version is marked superseded_by,
// the old chunks score is reduced by SUPERSEDE_PENALTY so the new version ranks
// above the old in cosine search. Per Leonard 嘅 retain-but-rank-down 策略:
// superseded sources stay in store (學校過渡期仍可能引用 old version), but new
// version surfaces first when both are topically relevant.
//
// SOURCE-OF-TRUTH for SUPERSEDED_IDS = dev/source/source_registry.json `superseded_by`
// field. When ingesting a new superseding version, add the old source_id here (same
// pattern as SOURCE_SETS — manual sync at ingest time). Penalty 0.05 chosen empirically:
// VE_CF 2021 trial cos≈0.794, VE_CF 2026 new≈0.753 (差 0.041); penalty 0.05 swaps
// the ranking (2021 → 0.744 < 2026), surfacing the official 2026 version first.
const SUPERSEDE_PENALTY = 0.05;
const SUPERSEDED_IDS = new Set<string>([
  // S183 — value_education framework 2026 supersedes:
  "edbcm183_2023_values_edu",
  // S194 — the real ICT 2021 C&A guide is now in the corpus (116 chunks), so the 2007/2015
  // edition it replaces takes the penalty. registry `ict_sss_2007_2015.superseded_by` is the
  // SSOT and was set in the same session. Note this rule could not be applied before now:
  // `ict_sss_2021` previously held the 公社科 guide, so there was no 2021 ICT edition to
  // supersede anything.
  "ict_sss_2007_2015",
]);

/**
 * S193 — SPOTLIGHT: sources the global ANN pass cannot reach yet.
 *
 * Failure mode this fixes (found S193 by live-probing the 4 sources the Option A pipeline
 * ingested unattended after S192): `searchWiki` asks Supabase for the global top-(top_k*5)
 * chunks above the threshold and applies the route's SOURCE_SET filter afterwards, in JS.
 * A newly ingested source with 3–14 chunks therefore has to out-rank ~16k chunks GLOBALLY
 * just to enter the over-fetch window — so neither adding it to a SOURCE_SET nor adding
 * TOPIC_KEYWORDS can make it findable. Measured live: edbcm094_2026 scores 0.722 against
 * its own title yet never appeared in top-8; edbcm113_2026 0.621; edbcm066_2026 0.696.
 *
 * Fix = the S174 footnote-overlay shape: exact cosine over this small set (route-independent,
 * ANN-independent), and if the source is not already visible, give its best chunk one lead
 * slot. SPOTLIGHT_LEAD_SCORE is set from measurement, not taste: on-topic direct matches
 * land 0.62–0.72, while 20 adversarial off-topic probes (法團校董會 / 採購招標 / 校車安全 /
 * 病假頂替 / 學校效率津貼 …) peak at 0.563 — so 0.60 admits the true matches and 0/20 of
 * the adversarial ones. Weak-but-real matches below 0.60 are deliberately NOT forced in:
 * at that cosine they are indistinguishable from off-topic neighbours.
 *
 * Lifecycle: the Option A executor appends each newly ingested source here automatically
 * (see dev/source/execute_ingest.py step 4b — keep the ack:spotlight markers, they are the
 * machine insertion point). An id can be pruned once the source is confirmed to surface
 * through the normal ANN path; leaving it costs one cosine per chunk per query.
 */
const SPOTLIGHT_LEAD_SCORE = 0.6;
/** One forced slot only — enough to turn "invisible" into "visible", while leaving 7 of 8
 *  slots organic (footnote leads may already hold up to 2). */
const SPOTLIGHT_MAX_LEADS = 1;
const SPOTLIGHT_SOURCE_IDS: string[] = [
  // ack:spotlight:start
  // S195 — a prune was attempted here and REVERTED the same session. All six stay.
  //
  // The attempt tested each source against the main path's whole-index ANN pool
  // (top_k*5 = 40, min_score 0.22) and found four entering at rank 0, which looked
  // like the overlay was no longer carrying them. The before/after eval pair says
  // otherwise: removing them turned ai_intro, net_scholar and pay_adjust from PASS
  // to FAIL, each losing exactly the source that had been pruned.
  //
  // The flaw was in the probe, not the overlay: it scored each source against
  // phrasings chosen to describe it ("人工智能初探 學與教"), while the queries that
  // matter are the bare short ones real users type ("人工智能初探") — and the
  // production path also expands queries before embedding, so the pool a probe sees
  // is not the pool production sees. Testing reachability with your own generous
  // phrasing measures the phrasing, not the retrieval.
  //
  // Before pruning any entry here, run dev/source/eval_retrieval.py before and after
  // against the LIVE endpoint. That pair is the only evidence that counts.
  "edbcm113_2026", // S193: 小學資訊與創新科技課程框架「人工智能初探」(3 chunks, ANN-starved in digital_education)
  "edbcm094_2026", // S193: 2026/27 資助學校教職員薪酬調整 (7 chunks) — S195 eval: pruning broke pay_adjust
  "edbcm073_2026", // S193: QEF 電子學習撥款 (12 chunks, S186 monitor — crowded out by DEBP corpus)
  "edbcm066_2026", // S193: 準英語教師獎學金 (14 chunks) — S195 eval: pruning broke net_scholar
  "iit_ai_framework_2026", // S194: 人工智能初探範疇正文 (18 chunks) — S195 eval: pruning broke ai_intro
  "edbc013_2026",  // S194: 非本地兒童入學 (9 chunks; the eval harness caught it missing, measured 0.619)
  "edbcm116_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  // S204 — the graduate-teacher-posts cluster. Measured after ingest + routing: adding the
  // ids to hr_admin and giving TOPIC_KEYWORDS the 編制 vocabulary changed nothing, because
  // the ANN over-fetch runs before the SOURCE_SET filter — the exact failure this block
  // documents. staff_est_sp_sch_pri is deliberately NOT here: it reaches top-8 on its own
  // (0.613 live), so it needs no forced slot.
  "staff_est_pri",        // 15 chunks — 全日制/半日制小學編制表 (the 幾多班→幾多老師 answer)
  "roles_functions_pri",  // 1 chunk
  "psm_sgt",              // 2 chunks
  "ppt_grad_pri_faq",     // 6 chunks
  "ppt_grad_pri_policy",  // 7 chunks
  "edbc19011",            // 12 chunks
  "faq_edbc19011",        // 17 chunks
  "edbcm099_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm135_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm108_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbc014_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm152_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  // S209 — g28 was added here and REMOVED the same session, before deploying.
  // The first probe used broad phrasings (「學校資訊保安」/「學校網絡安全」) and found
  // nothing, which looked like the fresh-small-source problem the overlay exists
  // for. Probing the whole-index pool at top_k=40/min_score=0.1 on the source's
  // ACTUAL content told a different story: 「Zoom 保安設定及使用建議」 puts g28 at
  // rank 0 @0.628 and 「殭屍網絡」 at rank 1 @0.396 — reachable on plain ANN with no
  // route and no overlay. The broad phrasings return nothing because g28 holds no
  // general statement of measures to return (see its registry notes), not because
  // retrieval cannot see it. An overlay entry would have cost an exact-cosine pass
  // on every query to fix a problem that does not exist. Same trap as the S195
  // prune, in the opposite direction: the phrasing you choose decides the answer.
  "edbcm156_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbc015_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm138_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm144_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbc016_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm141_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm136_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm167_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm124_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm155_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm134_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm142_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "iit_leaflet_2026", // S241: 小學資訊與創新科技科單張 (5 chunks; rollout years live only here)
  "edbc017_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm186_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm197_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm198_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm203_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm227_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm223_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  "edbcm229_2026", // (auto) Option A watcher ingest — prune once it surfaces via ANN
  // ack:spotlight:end
];

/**
 * S243 — every `approved_fact` chunk is withheld from search.
 *
 * The store holds 109 `approved_fact` chunks (source_id `role_facts_*`), copied from the
 * old Channel A fact base. They carry an EMPTY url and no page, so an answer built on one
 * cannot be traced, and they never update when the source documents do. S197 retired 9
 * whose substance a cited passage carries; S243 (Leonard) retired Channel A outright, so
 * all 109 are withheld here. The rows stay in Supabase until each one is either replaced
 * by a cited `footnote_curated` chunk or judged not worth keeping — the work queue and the
 * retirement rule live in `dev/knowledge/channel_a_option2_queue.json`.
 *
 * Reversible: drop this filter to bring the chunks back. Nothing is removed from Supabase.
 */
function retiredMirrorFilter<T extends { content_type?: string }>(r: T): boolean {
  return r.content_type !== "approved_fact";
}

/** S183 — Apply supersede penalty to results in place. Caller is responsible for
 *  re-sorting after (e.g. before any lead-detection or top_k slice). Idempotency
 *  note: only call once per result object (apply at chunk-mapping boundary, not
 *  in re-sort loops). */
function applySupersedePenalty<T extends { source_id: string; score: number }>(results: T[]): T[] {
  for (const r of results) {
    if (SUPERSEDED_IDS.has(r.source_id)) {
      r.score = r.score - SUPERSEDE_PENALTY;
    }
  }
  return results;
}

/**
 * S239 — interleaved merge of the expanded-query and raw-query routed searches.
 * MEASUREMENT FLAG: FEATURE_QUERY_FUSION=1. Unset = the single expanded search, as before.
 *
 * WHY. Every routed query is embedded as `query + QUERY_EXPANSIONS[category]`, a fixed
 * string of up to ~150 characters describing the WHOLE category. When the user asks
 * about one narrow subject inside that category, the fixed string outweighs it and
 * pulls the vector toward the category's most common material. Measured 2026-10-13 on
 * 「SEN學生留級安排」 inside the `sen` route (1,135 chunks): the two passages that
 * answer it (SAG §3.3.2) rank 1 and 4 against the raw query, and 209 and 88 against the
 * expanded one — so they never reach the 40-row candidate pool, and no re-rank or quota
 * change can bring them back. S228 measured the same thing at scale: 65 of 166 gold
 * items have no answering chunk anywhere in the expanded top-40. That is a candidate-
 * generation fault, which is why the earlier re-rank and quota experiments (all of which
 * re-order inside that pool) could not reach it. Splitting one more route per subject
 * (S227 `staff_appraisal`, `staffing`) fixes one subject at a time.
 *
 * WHAT. Both searches run in parallel over the same route. The window is filled by
 * taking the next row from each list in turn (expanded first), skipping ids and texts
 * already taken, then applying the per-source quota. Each reading of the question is
 * therefore guaranteed roughly half the window.
 *
 * WHY NOT RRF. Reciprocal-rank fusion was the first draft and was rejected on the
 * measurement it was meant to fix: a chunk present in BOTH lists at middling ranks
 * outscores a chunk ranked first in only one, and in that route the two top-40 lists
 * shared 8 rows — all generic SEN material — so the raw query's rank-1 answer reached
 * slot 8 for one phrasing and not at all for another. Interleaving put both answering
 * passages in the window for all three phrasings tried.
 *
 * SCORE. Each result keeps a cosine, never a fused value, so every downstream threshold
 * keeps its meaning: a chunk found by the expanded search keeps its expanded-scale
 * cosine (the scale VAULT_LEAD_SCORE was calibrated on); a chunk found ONLY by the raw
 * search carries its raw cosine. Raw cosines run lower than expanded ones (S229), so a
 * raw-only lead can only fail the judge bypass more often, never pass it more often —
 * the safe direction. The caller must NOT re-sort by score afterwards (it would undo
 * the merge).
 */
export function interleaveRankedLists<T extends { id: string; source_id: string; text: string; score: number }>(
  expanded: T[],
  raw: T[],
  topK: number,
  maxPerSource: number | undefined,
  bucketOf: (sourceId: string) => string = (s) => s
): T[] {
  const seenId = new Set<string>();
  const seenText = new Set<string>();
  const counts = new Map<string, number>();
  const out: T[] = [];
  const n = Math.max(expanded.length, raw.length);
  for (let i = 0; i < n && out.length < topK; i++) {
    for (const item of [expanded[i], raw[i]]) {
      if (!item || out.length >= topK) continue;
      if (seenId.has(item.id)) continue;
      seenId.add(item.id);
      const key = item.text.slice(0, 80);
      if (seenText.has(key)) continue;
      seenText.add(key);
      if (maxPerSource) {
        const b = bucketOf(item.source_id);
        const c = counts.get(b) ?? 0;
        if (c >= maxPerSource) continue;
        counts.set(b, c + 1);
      }
      out.push(item);
    }
  }
  return out;
}

/**
 * S219 — warm the Channel B overlay caches at startup instead of on the first search.
 *
 * Lives here rather than in wikiRepository because SPOTLIGHT_SOURCE_IDS is owned by this
 * module; the repository must not reach up into the API layer for it.
 */
export async function warmChannelBOverlays(): Promise<void> {
  await Promise.all([
    preloadOverlayCaches(SPOTLIGHT_SOURCE_IDS),
    // S241 — so the first circular-number query does not pay the index read. A failed
    // warm is not fatal: the pass loads on demand and fails open.
    process.env.FEATURE_CIRCULAR_NUMBER_LOOKUP === "1"
      ? warmCircularIndexWithRetry()
      : Promise.resolve(undefined),
  ]);
}

/** S241 patch 2 — a cold database can time the index read out at startup; keep trying in
 *  the background (6 × 30 s) instead of leaving it to the first user's query. */
async function warmCircularIndexWithRetry(): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      await loadCircularIndex();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 30_000));
    }
  }
}

export async function searchChannelB(
  request: SearchChannelBRequest,
  embedFn: EmbedFn,
  llmFn?: LlmFn,
  /** S211 — optional separate model for the relevance judge; defaults to llmFn. */
  judgeFn?: LlmFn
): Promise<SearchChannelBResponse> {
  const {
    query,
    topic,
    content_type,
    min_score = 0.22,
    top_k = 8,
    include_statistical = false,
    synthesize: doSynthesize = true,
    enable_topic_filter = true,
  } = request;

  if (!query?.trim()) {
    throw new Error("query is required");
  }

  // Graceful degradation: if Supabase (Channel B backing store) is not
  // configured, return an explicit degraded response instead of throwing.
  // This keeps the dedicated endpoint at HTTP 200 and lets the combined
  // handler fall back to Channel A only.
  if (!isSupabaseConfigured()) {
    return degradedChannelBResponse(query);
  }

  // Validate optional topic filter
  if (topic && !(TOPIC_IDS as readonly string[]).includes(topic)) {
    throw new Error(`Invalid topic: ${topic}`);
  }

  // Auto-detect query category for source filtering
  const detectedCategory = enable_topic_filter ? detectQueryCategory(query) : null;
  const sourceIds = detectedCategory ? SOURCE_SETS[detectedCategory] : undefined;

  // When a topic filter is active we've already narrowed to relevant sources,
  // so we can afford a lower similarity threshold to surface relevant chunks
  // that use different terminology (e.g. "財政限額" vs "採購門檻").
  const effectiveMinScore = sourceIds ? Math.min(min_score, 0.08) : min_score;

  // Expand the query with category vocabulary to align the embedding with
  // the terminology used in the target source documents.
  const embeddingQuery = detectedCategory ? expandQuery(query, detectedCategory) : query;

  // Per-source quota: cap each source_id at ~top_k/3 (min 2) so that a single
  // dominant source like SAG (415 chunks) can't monopolize results and crowd
  // out smaller, more relevant guides like g04 (7 chunks) or g29 (132 chunks).
  // Disabled when narrowing to a single source (no diversity needed there).
  //
  // S226 — MAX_PER_SOURCE exists to MEASURE this cap, not to change it. Unset (the
  // production state) reproduces the formula above exactly, so the default path is
  // byte-identical; `capFromEnv` returns undefined for anything that is not a
  // positive integer, because a typo silently widening the quota on the deployed
  // service is worse than the typo being ignored.
  //
  // Why it was needed: the S226 chunk-layer diagnosis measured 16 of 61
  // right-document-wrong-passage items where the answering chunk out-scored the
  // 8th returned chunk while its source already held exactly 3 slots — in the top
  // 8 by score, outside its own source's top 3, dropped by this cap. The quota is
  // applied client-side in `wikiRepository.ts`, so there is no way to A/B it from
  // outside the process, and re-implementing the post-filter chain in a probe
  // would have been a port of ranking logic.
  const capOverride = capFromEnv(process.env.MAX_PER_SOURCE);
  const maxPerSource =
    sourceIds && sourceIds.length <= 1
      ? undefined
      : capOverride ?? Math.max(2, Math.ceil(top_k / 3));

  const embeddingQueryVec = await embedFn(embeddingQuery);
  const searchOpts = {
    minScore: effectiveMinScore,
    topK: top_k,
    queryVec: embeddingQueryVec,
    // S226 — the raw query, used only by the lexical re-rank measurement flag.
    // `embeddingQuery` below may carry up to 21 route vocabulary terms, which is
    // what the embedding wants and the opposite of what word overlap wants.
    rerankQuery: query,
    ...(topic ? { topic } : {}),
    ...(content_type ? { contentType: content_type } : {}),
    ...(maxPerSource ? { maxPerSource } : {}),
  };

  // S214 Phase B candidate: filter to the detected route BEFORE exact vector ranking.
  // The separately named RPC avoids the historical PostgREST overload failure. This is
  // opt-in and best-effort until the full gold before/after gate passes.
  //
  // S220 — the ordering here was inverted against its own name and comment. The full
  // corpus ANN search ran unconditionally FIRST and the routed search ran AFTER it,
  // overwriting the result: a routed query paid for BOTH and threw the expensive half
  // away. Measured 2026-09-08: full-corpus match_wiki_chunks 2.96-5.29s versus routed
  // exact 0.45-1.03s, so the flag ADDED roughly three seconds to ~69% of gold queries
  // rather than removing them. That, not a system-wide shortage of headroom, is what
  // S219 measured as an 11.1% failure rate at the 8s service_role ceiling and projected
  // as 26.4% against anon's real 3s statement_timeout.
  //
  // Two invariants this must preserve, in order of importance:
  //   1. Flag OFF is unchanged. routeFirst is false, rawResults stays empty, and the
  //      full search runs exactly as before with the same options object.
  //   2. Fail open. A routed search that throws OR returns nothing falls through to the
  //      full search, so the candidate path can never leave Channel B worse off.
  const routeFirst = process.env.FEATURE_ROUTE_FIRST_SEARCH === "1" && !!sourceIds;
  let rawResults: Awaited<ReturnType<typeof searchWiki>> = [];

  // S239 — see interleaveRankedLists(). Only meaningful when the query was actually expanded;
  // a route without QUERY_EXPANSIONS embeds the raw query already. Fail direction: any
  // error in the fused path leaves `fusedResults` undefined and falls through to the
  // single expanded search below, unchanged.
  const queryFusion =
    routeFirst && process.env.FEATURE_QUERY_FUSION === "1" && embeddingQuery !== query;
  let fusedResults: ChannelBResult[] | undefined;
  // Hoisted so the fused path's raw embedding is reused by the overlays below; with the
  // flag unset it is still undefined at the point the overlays compute it, as before.
  let rawVec: number[] | undefined;

  if (queryFusion && sourceIds) {
    try {
      rawVec = await embedFn(query);
      const poolSize = top_k * 5;
      const poolOpts = { ...searchOpts, topK: poolSize, maxPerSource: undefined, sourceIds };
      const [expList, rawList] = await Promise.all([
        searchWikiRoutedExact(embeddingQuery, embedFn, poolOpts),
        searchWikiRoutedExact(query, embedFn, { ...poolOpts, queryVec: rawVec }),
      ]);
      const prep = (rows: typeof expList) => {
        const r = rows.map(toChannelBResult).filter(retiredMirrorFilter);
        applySupersedePenalty(r);
        return r.sort((a, b) => b.score - a.score);
      };
      if (expList.length > 0 || rawList.length > 0) {
        fusedResults = interleaveRankedLists(prep(expList), prep(rawList), top_k, maxPerSource, quotaBucket);
      }
    } catch {
      fusedResults = undefined;
    }
  }

  if (!fusedResults && routeFirst && sourceIds) {
    try {
      rawResults = await searchWikiRoutedExact(embeddingQuery, embedFn, {
        ...searchOpts,
        sourceIds,
      });
    } catch {
      // Candidate failure must not degrade the established Channel B path.
      rawResults = [];
    }
  }

  if (!fusedResults && rawResults.length === 0) {
    rawResults = await searchWiki(embeddingQuery, embedFn, {
      ...searchOpts,
      ...(sourceIds ? { sourceIds } : {}),
    });
  }

  let results: ChannelBResult[];
  if (fusedResults) {
    // Penalty already applied per list before fusion; re-sorting by score here would
    // undo the fused order (raw-only rows carry the lower raw-scale cosine).
    results = fusedResults;
  } else {
    results = rawResults.map(toChannelBResult).filter(retiredMirrorFilter);

    // S183 — Apply supersede penalty + re-sort. Old-version chunks (registered in
    // SUPERSEDED_IDS) get score reduced so the new version ranks first when both
    // are topically relevant. Run after mapping, before any lead detection.
    applySupersedePenalty(results);
    results.sort((a, b) => b.score - a.score);
  }

  // S214 Gate 2A2b — captured before any overlay touches `results`, so the
  // judge-bypass test always reads the true main-search lead, not whichever
  // overlay ends up in the forced prefix.
  const mainSearchLead = results.find(
    (r) => include_statistical || (r.content_type !== "stat_fact" && !r.source_id.startsWith("stat_"))
  );

  // S193 — one raw-query embedding shared by both route-independent overlay passes below.
  // Net embedding calls are unchanged: the footnote pass used to compute this itself.
  if (!rawVec) {
    try {
      rawVec = await embedFn(query);
    } catch {
      rawVec = undefined; // each overlay falls back to embedding on its own
    }
  }

  // Slots reserved at the front of `results` by an overlay lead, so a later overlay
  // inserts behind them instead of displacing them.
  let forcedLeads = 0;
  let exactSynthesisSourceIds: ReadonlySet<string> | undefined;

  // S174 — route-independent footnote pass (see FOOTNOTE_MIN_SCORE above). Exact cosine
  // over the curated footnote overlay (bypasses routing AND ivfflat recall). Uses the RAW
  // query (footnote chunks are not category-tuned). Best-effort: never fails search.
  try {
    const fnRaw = await searchFootnotes(query, embedFn, FOOTNOTE_MIN_SCORE, 6, rawVec);
    if (fnRaw.length > 0) {
      const fnResults = fnRaw.map(toChannelBResult).filter(retiredMirrorFilter);
      // S183 — apply supersede penalty to footnote results too (footnote overlay is
      // independent retrieve path, needs the same governance rule).
      applySupersedePenalty(fnResults);
      // Strong footnote matches lead (guaranteed synthesis-window slot); weaker ones
      // merge by score. Dedup by id; main results keep score order behind the lead.
      // S196 — cosine alone is not sufficient to grant the lead (see
      // FOOTNOTE_LEAD_MIN_OVERLAP): the footnote must also share subject-matter
      // vocabulary with the query. A footnote that fails the gate is NOT dropped — it
      // still merges into `rest` by score. Only the forced slot and the judge bypass
      // that rides on it are withheld.
      const informative = await footnoteInformativeBigrams();
      const qBigrams = queryInformativeBigrams(query, informative);
      // The gate may only judge a query that carries enough Chinese subject vocabulary to
      // be judged by. An English or number-led query ("NET Grant School Plan / School
      // Report 要點？") reduces to one generic bigram, and demanding overlap from that
      // measures the language of the question, not its subject. Fail OPEN below the bar —
      // the safe direction is the pre-S196 behaviour (playbook:
      // heuristic-failure-direction-decouple). Measured: with this rule all 206 curated
      // footnotes still win the lead on their own question; without it, requiring 2 shared
      // bigrams silently cost the NET Grant footnote its lead.
      const gateApplies = qBigrams.size >= FOOTNOTE_LEAD_MIN_OVERLAP;
      const lead = fnResults
        .filter(
          (r) =>
            r.score >= FOOTNOTE_LEAD_SCORE &&
            (!gateApplies || overlapWith(qBigrams, r.text) >= FOOTNOTE_LEAD_MIN_OVERLAP)
        )
        .slice(0, 2);
      const seen = new Set(lead.map((r) => r.id));
      const rest: ChannelBResult[] = [];
      for (const r of [...results, ...fnResults]) {
        if (seen.has(r.id)) continue;
        seen.add(r.id);
        rest.push(r);
      }
      rest.sort((a, b) => b.score - a.score);
      results = [...lead, ...rest];
      forcedLeads = lead.length;
    }
  } catch {
    // a footnote-pass failure must never break the main search
  }

  // S193 — spotlight pass (see SPOTLIGHT_SOURCE_IDS above). Exact cosine over the small set
  // of recently ingested sources the global ANN over-fetch cannot reach. Only fires when the
  // source is not already visible in `results`, and only at ≥ SPOTLIGHT_LEAD_SCORE — so it
  // adds reachability without adding mid-pack noise. Best-effort: never fails search.
  try {
    const spotRaw = await searchSpotlightSources(
      query,
      embedFn,
      SPOTLIGHT_SOURCE_IDS,
      SPOTLIGHT_LEAD_SCORE,
      SPOTLIGHT_MAX_LEADS + 1,
      rawVec
    );
    if (spotRaw.length > 0) {
      const spot = spotRaw.map(toChannelBResult).filter(retiredMirrorFilter);
      applySupersedePenalty(spot);
      spot.sort((a, b) => b.score - a.score);
      const visibleSources = new Set(results.map((r) => r.source_id));
      const seenIds = new Set(results.map((r) => r.id));
      const spotLead = spot
        .filter(
          (r) =>
            !visibleSources.has(r.source_id) &&
            !seenIds.has(r.id) &&
            r.score >= SPOTLIGHT_LEAD_SCORE
        )
        .slice(0, SPOTLIGHT_MAX_LEADS);
      if (spotLead.length > 0) {
        results = [
          ...results.slice(0, forcedLeads),
          ...spotLead,
          ...results.slice(forcedLeads),
        ];
        forcedLeads += spotLead.length;
      }
    }
  } catch {
    // a spotlight-pass failure must never break the main search
  }

  // S211 — establishment-row pass. The one lookup in this pipeline that is lexical rather
  // than a similarity score, because the thing it matches on is not a similarity: on the
  // staff establishment tables the class count IS the index column, and 36 near-identical
  // rows differing by a few digits all sit within a few hundredths of each other. Measured
  // before this existed, 「12 班小學有幾多個學位教師」 returned 校長1／不設副校長／學位教師2／
  // 助理7／合計10 with no hedge; the row reads 校長1／副校長1／學位教師5／助理14／合計21. The
  // pipeline had picked a different row of the same table and labelled it 12 classes, and
  // neither the judge nor a tighter bar can catch that — to both of them every row of that
  // table reads the same (the limit S195 named). Re-chunking alone does not fix it either:
  // one row per chunk was measured and the right row still did not rank; the synthesizer
  // then interpolated from the 6-, 7- and 8-class rows instead.
  // Fires only when the query names a class count, matches on 「N 班的教學人員編制」 so it
  // cannot hit a 「12至17班」 range or a page number, and forces the hits to the front. Two
  // rows match a given N (全日制 and 半日制) — the honest answer when the query says neither.
  // Best-effort: never fails search.
  // 觸發條件跟 staffing 路由走，唔喺呢度另寫一次（AGENTS §3b：一條規則一個定義）。單靠
  // 「數字＋班」過寬——實測「小一派位第 1 班點分」會被塞入八段編制表，答案變咗講教學人員編制。
  const classCountMatch =
    detectedCategory === "staffing" ? query.match(/([0-9０-９]{1,2})\s*班/) : null;
  if (classCountMatch) {
    try {
      const estRaw = await searchEstablishmentRows(
        Number(classCountMatch[1].replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10))),
        ESTABLISHMENT_SOURCE_IDS
      );
      // S211 — 全日制 unless the question asks for 半日制.
      //
      // EDB still publishes both tables in this document (全日制 on pages 1-2, 半日制 from
      // page 3, both「由 2022/23 學年起生效」), so the rows stay in the corpus and remain
      // retrievable by asking for them. What changed is which one leads: whole-day is the
      // operative arrangement for aided and government primary schools (Leonard,
      // 2026-09-01; EDB's own 小學全日制 page describes whole-day as the policy and counts
      // 400-odd whole-day primary schools). Returning both side by side read as two live
      // options — 「全日制 5 名／半日制 4 名」 — which invites a school to size an
      // establishment against an arrangement it does not run. The half-day figures are
      // still correct as published; they are just not the answer to an unqualified question.
      const wantsHalfDay = /半日制|半日/.test(query);
      const estLead = estRaw
        .map(toChannelBResult)
        .filter(retiredMirrorFilter)
        .filter((r) =>
          wantsHalfDay ? r.text.includes("半日制") : !r.text.includes("半日制")
        );
      // S214 Gate 2A2b — estLead always wins, even when ANN already surfaced
      // the same chunk id lower down (a prior `!seenIds.has` filter dropped
      // estLead in that case, so the exact score-1 row never got promoted).
      // S214 Gate 2A2b (2nd pass) — drop EVERY other ESTABLISHMENT_SOURCE_IDS
      // row too, not just the duplicate id: on this table, a 12-/14-class row
      // sitting beside the exact 24-class row is conflicting evidence, not
      // context (S211's class-row ambiguity, at the synthesis layer instead
      // of the retrieval layer). Other sources are untouched.
      if (estLead.length > 0) {
        const estSourceIds = new Set(ESTABLISHMENT_SOURCE_IDS);
        results = [
          ...estLead,
          ...results.filter((r) => !estSourceIds.has(r.source_id)),
        ];
        exactSynthesisSourceIds = estSourceIds;
        forcedLeads += estLead.length;
      }
    } catch {
      // an establishment-pass failure must never break the main search
    }
  }

  // S241 — circular-number pass (FEATURE_CIRCULAR_NUMBER_LOOKUP, default off). A query that
  // names a circular by number is asking for that document; the embedding cannot read the
  // number (2/75 reached the window on production, see lib/circularRef.ts). So the number
  // is looked up in an index built from each circular's own header, and the best chunks
  // OF THAT DOCUMENT (exact cosine inside that one source, against the query with the reference
  // cut out when anything is left) go first.
  // Ahead of every other overlay: an explicit document identifier outranks a similarity.
  // The judge still runs — mainSearchLead was captured before any overlay, so this can
  // never open a bypass. Unknown number or any failure = no-op.
  const circularRef =
    process.env.FEATURE_CIRCULAR_NUMBER_LOOKUP === "1" ? parseCircularRef(query) : null;
  if (circularRef) {
    try {
      const sourceId = await resolveCircularSource(circularRef);
      if (sourceId) {
        // Inside the document, rank by what the query asks, not by the number it was found
        // by (lib/circularRef.ts circularTopic). A bare reference keeps the raw vector.
        const topic = circularTopic(query);
        const hits = await searchWikiRoutedExact(topic ?? query, embedFn, {
          sourceIds: [sourceId],
          topK: CIRCULAR_MAX_LEADS,
          queryVec: topic ? undefined : rawVec,
        });
        const circLead = hits.map(toChannelBResult).filter(retiredMirrorFilter);
        if (circLead.length > 0) {
          const leadIds = new Set(circLead.map((r) => r.id));
          results = [...circLead, ...results.filter((r) => !leadIds.has(r.id))];
          forcedLeads += circLead.length;
        }
      }
    } catch (err) {
      // a circular-pass failure must never break the main search — but it must be
      // visible: the first deploy failed this way for a day with no trace (S241).
      console.warn("[circular-pass] failed open:", String(err).slice(0, 160));
    }
  }

  // Filter out statistical facts unless explicitly requested:
  //   - content_type "stat_fact" (auto-approved stats)
  //   - source_id starting with "stat_" (vault extracts from statistical sources)
  if (!include_statistical) {
    results = results.filter(r =>
      r.content_type !== "stat_fact" && !r.source_id.startsWith("stat_")
    );
  }

  // Apply top_k. The S174 footnote-pass merge already ordered results (strong footnotes
  // lead, remaining results by score); don't re-sort or the lead slot would be undone.
  results = results.slice(0, top_k);

  // LLM synthesis
  let synthesis: string | undefined;
  if (doSynthesize && llmFn && results.length > 0) {
    synthesis = await synthesizeAnswer(
      query,
      results,
      llmFn,
      mainSearchLead,
      exactSynthesisSourceIds,
      judgeFn ?? llmFn,
      rawVec
    );
  }

  return {
    query,
    channel: "B",
    ...(synthesis !== undefined ? { synthesis } : {}),
    total: results.length,
    results,
  };
}
