#!/usr/bin/env python3
"""
repage_pdfs.py — CB-3 Option C (pilot): re-extract marker-less PDF vault
sources with explicit `=== Page N ===` separators so the page-carry chunker
(`build_wiki_index.chunk_text_with_page_carry`) can resolve a page for every
downstream chunk. Required because Channel-B north star = answer + guideline +
**page number**, and the existing `expand_vault.py` pipeline joins page text
without page markers.

Pilot scope (S119 follow-up, Leonard-approved): sag_2025_11, g06, g26
  - All 3 confirmed PDF source_type with reachable url_primary in
    source_registry.json (HTTP 200 HEAD probed before scripting).
  - HTML / xlsx sources are out of scope: structural ceiling (no #page=N).

Behaviour:
  - Default = dry-run. Downloads PDF in-memory, extracts page-by-page,
    counts markers, would-write report. NO disk write.
  - --write: backup old extract(s) to `dev/vault/<src>/_pre_repage_<ts>/`,
    then write consolidated `extract_<src>_repaged.txt` (header preserved
    from old, with `# repaged_at:` + `# repaged_pages:` + `# pipeline:`
    annotations appended).

Run from repo root:
  python3 dev/vault/repage_pdfs.py --only sag_2025_11,g06,g26            # dry-run
  python3 dev/vault/repage_pdfs.py --only sag_2025_11,g06,g26 --write    # mutate vault
"""
import argparse
import json
import re
import shutil
import ssl
import sys
import urllib.error
import urllib.request
from urllib.parse import urlsplit, urlunsplit, quote
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
VAULT_DIR = REPO_ROOT / "dev" / "vault"
REGISTRY = REPO_ROOT / "dev" / "source" / "source_registry.json"

PAGE_RE = re.compile(r"={2,}\s*Page\s*\d+\s*={2,}", re.IGNORECASE)
HEADER_RE = re.compile(r"^(# .+\n)+", re.MULTILINE)

# source_id -> list of legacy extract files to back up + remove
PILOT_LEGACY = {
    # S120 pilot (already done — kept for restartable / idempotent driver lookup)
    "sag_2025_11": [
        VAULT_DIR / "sag_2025_11" / "extract_sag_ch1_ch3_ch6_ch7.txt",
        VAULT_DIR / "sag_2025_11" / "extract_sag_ch2_ch4_ch5.txt",
    ],
    "g06": [VAULT_DIR / "g06" / "extract_g06.txt"],
    "g26": [VAULT_DIR / "g26" / "extract_g26.txt"],
    # S121 broader batch-1 (10 sources, size desc, cross-KLA, excludes g24/g29 dup-risk)
    "tech_kla_guide_2017": [VAULT_DIR / "tech_kla_guide_2017" / "extract_tech_kla_guide_2017.txt"],
    "eng_lit_guide_2023": [VAULT_DIR / "eng_lit_guide_2023" / "extract_eng_lit_guide_2023.txt"],
    "ls_jss_2010": [VAULT_DIR / "ls_jss_2010" / "extract_ls_jss_2010.txt"],
    "religious_edu_jss_2024": [VAULT_DIR / "religious_edu_jss_2024" / "extract_religious_edu_jss_2024.txt"],
    "geog_sss_2007_2022": [VAULT_DIR / "geog_sss_2007_2022" / "extract_geog_sss_2007_2022.txt"],
    "ces_jss_2024": [VAULT_DIR / "ces_jss_2024" / "extract_ces_jss_2024.txt"],
    "phys_sss_2007_2015": [VAULT_DIR / "phys_sss_2007_2015" / "extract_phys_sss_2007_2015.txt"],
    "chi_hist_sss_2007_2015": [VAULT_DIR / "chi_hist_sss_2007_2015" / "extract_chi_hist_sss_2007_2015.txt"],
    "chem_sss_2007_2018": [VAULT_DIR / "chem_sss_2007_2018" / "extract_chem_sss_2007_2018.txt"],
    "geog_jss": [VAULT_DIR / "geog_jss" / "extract_geog_jss.txt"],
    # S123 broader batch-2 (10 sources; 7 SSS C&A guides + values_edu spine; 3 swap vs original size-desc to avoid superseder chain risk for music/va/ethics_relig 2015-2019)
    "eng_sss_guide_2021": [VAULT_DIR / "eng_sss_guide_2021" / "extract_eng_sss_guide_2021.txt"],
    "ict_sss_2007_2015": [VAULT_DIR / "ict_sss_2007_2015" / "extract_ict_sss_2007_2015.txt"],
    "ma_sss_cag_2017": [VAULT_DIR / "ma_sss_cag_2017" / "extract_ma_sss_cag_2017.txt"],
    "bio_sss_2007_2015": [VAULT_DIR / "bio_sss_2007_2015" / "extract_bio_sss_2007_2015.txt"],
    "tour_hosp_sss_2007_2015": [VAULT_DIR / "tour_hosp_sss_2007_2015" / "extract_tour_hosp_sss_2007_2015.txt"],
    "values_edu_framework_2021_trial": [VAULT_DIR / "values_edu_framework_2021_trial" / "extract_values_edu_framework_2021_trial.txt"],
    "ethics_relig_sss_2024": [VAULT_DIR / "ethics_relig_sss_2024" / "extract_ethics_relig_sss_2024.txt"],
    "history_sss_2007_2015": [VAULT_DIR / "history_sss_2007_2015" / "extract_history_sss_2007_2015.txt"],
    "music_sss_2024": [VAULT_DIR / "music_sss_2024" / "extract_music_sss_2024.txt"],
    "tl_sss_2007_2015": [VAULT_DIR / "tl_sss_2007_2015" / "extract_tl_sss_2007_2015.txt"],
    # S124 broader batch-3 (10 sources; Chinese/English Language + Applied Tech/BAFS; dat_sss_2007_2015+dat_sss_supp_2020 both included as registry-confirmed parallel docs)
    "chi_sss_guide_2021": [VAULT_DIR / "chi_sss_guide_2021" / "extract_chi_sss_guide_2021.txt"],
    "chi_lit_guide_2025": [VAULT_DIR / "chi_lit_guide_2025" / "extract_chi_lit_guide_2025.txt"],
    "eng_nat_sec_2025": [VAULT_DIR / "eng_nat_sec_2025" / "extract_eng_nat_sec_2025.txt"],
    "eng_jss_supp_2018": [VAULT_DIR / "eng_jss_supp_2018" / "extract_eng_jss_supp_2018.txt"],
    "ma_sss_diversity_2021": [VAULT_DIR / "ma_sss_diversity_2021" / "extract_ma_sss_diversity_2021.txt"],
    "ct_programming_pri_2020": [VAULT_DIR / "ct_programming_pri_2020" / "extract_ct_programming_pri_2020.txt"],
    "bafs_sss_2007_2020": [VAULT_DIR / "bafs_sss_2007_2020" / "extract_bafs_sss_2007_2020.txt"],
    "hmsc_sss_2007_2015": [VAULT_DIR / "hmsc_sss_2007_2015" / "extract_hmsc_sss_2007_2015.txt"],
    "dat_sss_2007_2015": [VAULT_DIR / "dat_sss_2007_2015" / "extract_dat_sss_2007_2015.txt"],
    "dat_sss_supp_2020": [VAULT_DIR / "dat_sss_supp_2020" / "extract_dat_sss_supp_2020.txt"],
    # S125 broader batch-4 (10 sources; ICT/Chi-Hist/Econ/Geog supp/Arts KLA + Music National Anthem; supersede chain audit 10/10 KEEP — ict_sss_2021/econ_sss_2025/econ_sss_supp_2025/arts_kla_guide_2017 are superseder versions, self-valid for page-tracing)
    "ict_sss_2021": [VAULT_DIR / "ict_sss_2021" / "extract_ict_sss_2021.txt"],
    "chi_hist_jss_ncs_2019": [VAULT_DIR / "chi_hist_jss_ncs_2019" / "extract_chi_hist_jss_ncs_2019.txt"],
    "chi_hist_jss_bilingual_2019": [VAULT_DIR / "chi_hist_jss_bilingual_2019" / "extract_chi_hist_jss_bilingual_2019.txt"],
    "econ_sss_2025": [VAULT_DIR / "econ_sss_2025" / "extract_econ_sss_2025.txt"],
    "econ_sss_supp_2025": [VAULT_DIR / "econ_sss_supp_2025" / "extract_econ_sss_supp_2025.txt"],
    "geog_sss_supp_2022": [VAULT_DIR / "geog_sss_supp_2022" / "extract_geog_sss_supp_2022.txt"],
    "geog_sss_summary_2022": [VAULT_DIR / "geog_sss_summary_2022" / "extract_geog_sss_summary_2022.txt"],
    "geog_sss_update_brief": [VAULT_DIR / "geog_sss_update_brief" / "extract_geog_sss_update_brief.txt"],
    "arts_kla_guide_2017": [VAULT_DIR / "arts_kla_guide_2017" / "extract_arts_kla_guide_2017.txt"],
    "music_national_anthem_2024": [VAULT_DIR / "music_national_anthem_2024" / "extract_music_national_anthem_2024.txt"],
    # S125b broader batch-5 (10 sources; Vanilla strategy — 0 deprecation; superseder pe_sss_2023/sci_jss_framework_2025 page-carry while pe_sss_2007_2015/sci_jss_supp_2017 stale stay deferred to batch-6; 5 pri_science circulars same-series cluster)
    "g24": [VAULT_DIR / "g24" / "extract_g24.txt"],
    "g29": [VAULT_DIR / "g29" / "extract_g29.txt"],
    "sci_jss_framework_2025": [VAULT_DIR / "sci_jss_framework_2025" / "extract_sci_jss_framework_2025.txt"],
    "pe_sss_2023": [VAULT_DIR / "pe_sss_2023" / "extract_pe_sss_2023.txt"],
    "edbcm183_2023_values_edu": [VAULT_DIR / "edbcm183_2023_values_edu" / "extract_edbcm183_2023_values_edu.txt"],
    "sec_curr_guide_2017_booklet_6a": [VAULT_DIR / "sec_curr_guide_2017_booklet_6a" / "extract_sec_curr_guide_2017_booklet_6a.txt"],
    "edbcm58_2024_pri_science": [VAULT_DIR / "edbcm58_2024_pri_science" / "extract_edbcm58_2024_pri_science.txt"],
    "pri_science_cert_course_list": [VAULT_DIR / "pri_science_cert_course_list" / "extract_pri_science_cert_course_list.txt"],
    "edbcm57_2024_pri_science": [VAULT_DIR / "edbcm57_2024_pri_science" / "extract_edbcm57_2024_pri_science.txt"],
    "edbcm243_2024_pri_science": [VAULT_DIR / "edbcm243_2024_pri_science" / "extract_edbcm243_2024_pri_science.txt"],
    # S125c broader batch-6 Hybrid strategy (2 page-carry orphan small + 2 DROP-only deprecation handled by cb3_deprecate_stale.py)
    "g15": [VAULT_DIR / "g15" / "extract_g15.txt"],
    "edbcm98_2024_pri_science": [VAULT_DIR / "edbcm98_2024_pri_science" / "extract_edbcm98_2024_pri_science.txt"],
    # S129 batch-7 content refresh (S128 freshness check揭 14 sources EDB live内容更新，揀 3 PDF marker-bearing 重 page-carry對齊 latest content；arts_kla_guide_2017 既在 PILOT_LEGACY/OUT batch-4 entries 重用，下面只 add music + va P1-S6 兩條)
    "music_p1_s6_2024": [VAULT_DIR / "music_p1_s6_2024" / "extract_music_p1_s6_2024.txt"],
    "va_p1_s6_2024": [VAULT_DIR / "va_p1_s6_2024" / "extract_va_p1_s6_2024.txt"],
    # S132 Phase 3b: 6 stale Vanilla-preserved sources page-carry per Leonard rule (新版唔明寫「取代」→ 留並照做 page-carry；audit 0 DROP)
    "va_sss_2015": [VAULT_DIR / "va_sss_2015" / "extract_va_sss_2015.txt"],
    "ethics_relig_sss_2007_2019": [VAULT_DIR / "ethics_relig_sss_2007_2019" / "extract_ethics_relig_sss_2007_2019.txt"],
    "music_sss_2015": [VAULT_DIR / "music_sss_2015" / "extract_music_sss_2015.txt"],
    "econ_sss_2007_2015": [VAULT_DIR / "econ_sss_2007_2015" / "extract_econ_sss_2007_2015.txt"],
    "econ_sss_supp_2015": [VAULT_DIR / "econ_sss_supp_2015" / "extract_econ_sss_supp_2015.txt"],
    "bafs_sss_2007_2015": [VAULT_DIR / "bafs_sss_2007_2015" / "extract_bafs_sss_2007_2015.txt"],
    # S135 Phase 3a #3: NEW source backfill (西史初中 coverage gap, §E.12 URL re-discovery).
    # "legacy" = header-only stub seed (no prior extract existed); repage carries its
    # header forward into the repaged file, then backs up + removes the stub.
    "history_jss_2019": [VAULT_DIR / "history_jss_2019" / "extract_history_jss_2019.txt"],
    # S135 Phase 3c: NEW source backfill (edbc197/2024 通函 PDF, §E.12 URL re-discovery; same stub-seed path)
    "edbc197_2024_ph_pri": [VAULT_DIR / "edbc197_2024_ph_pri" / "extract_edbc197_2024_ph_pri.txt"],
    # S138 SEN data-gap backfill: 《特殊學校課程指引》(2024) — §E.12 URL re-discovery (registry index.html → direct CGSS Full PDF; mojibake pre-flight CLEAN). Same stub-seed path.
    "g10": [VAULT_DIR / "g10" / "extract_g10.txt"],
    # S138 SEN data-gap backfill: 《全校參與模式融合教育運作指南》(2026-01) — §E.12 (registry wsa hub html → direct SENSE-portal PDF; mojibake pre-flight CLEAN).
    "g19": [VAULT_DIR / "g19" / "extract_g19.txt"],
    # S141 SEN-adjacent backfill: 《為有特殊教育需要學生提供校內考試特別安排》(2025-09) — sea_guide_c.pdf
    # discovered under the sen_curr_area hub (the 3 named 0-chunk ids were hub/HTML-only/dup; this is
    # the only clean page-carryable PDF). mojibake pre-flight CLEAN. Same stub-seed path as g10/g19.
    "sen_exam_arrangements_2025": [VAULT_DIR / "sen_exam_arrangements_2025" / "extract_sen_exam_arrangements_2025.txt"],
}

# source_id -> consolidated output filename (single repaged extract per source)
PILOT_OUT = {
    "sag_2025_11": VAULT_DIR / "sag_2025_11" / "extract_sag_2025_11_repaged.txt",
    "g06": VAULT_DIR / "g06" / "extract_g06_repaged.txt",
    "g26": VAULT_DIR / "g26" / "extract_g26_repaged.txt",
    "tech_kla_guide_2017": VAULT_DIR / "tech_kla_guide_2017" / "extract_tech_kla_guide_2017_repaged.txt",
    "eng_lit_guide_2023": VAULT_DIR / "eng_lit_guide_2023" / "extract_eng_lit_guide_2023_repaged.txt",
    "ls_jss_2010": VAULT_DIR / "ls_jss_2010" / "extract_ls_jss_2010_repaged.txt",
    "religious_edu_jss_2024": VAULT_DIR / "religious_edu_jss_2024" / "extract_religious_edu_jss_2024_repaged.txt",
    "geog_sss_2007_2022": VAULT_DIR / "geog_sss_2007_2022" / "extract_geog_sss_2007_2022_repaged.txt",
    "ces_jss_2024": VAULT_DIR / "ces_jss_2024" / "extract_ces_jss_2024_repaged.txt",
    "phys_sss_2007_2015": VAULT_DIR / "phys_sss_2007_2015" / "extract_phys_sss_2007_2015_repaged.txt",
    "chi_hist_sss_2007_2015": VAULT_DIR / "chi_hist_sss_2007_2015" / "extract_chi_hist_sss_2007_2015_repaged.txt",
    "chem_sss_2007_2018": VAULT_DIR / "chem_sss_2007_2018" / "extract_chem_sss_2007_2018_repaged.txt",
    "geog_jss": VAULT_DIR / "geog_jss" / "extract_geog_jss_repaged.txt",
    # S123 broader batch-2
    "eng_sss_guide_2021": VAULT_DIR / "eng_sss_guide_2021" / "extract_eng_sss_guide_2021_repaged.txt",
    "ict_sss_2007_2015": VAULT_DIR / "ict_sss_2007_2015" / "extract_ict_sss_2007_2015_repaged.txt",
    "ma_sss_cag_2017": VAULT_DIR / "ma_sss_cag_2017" / "extract_ma_sss_cag_2017_repaged.txt",
    "bio_sss_2007_2015": VAULT_DIR / "bio_sss_2007_2015" / "extract_bio_sss_2007_2015_repaged.txt",
    "tour_hosp_sss_2007_2015": VAULT_DIR / "tour_hosp_sss_2007_2015" / "extract_tour_hosp_sss_2007_2015_repaged.txt",
    "values_edu_framework_2021_trial": VAULT_DIR / "values_edu_framework_2021_trial" / "extract_values_edu_framework_2021_trial_repaged.txt",
    "ethics_relig_sss_2024": VAULT_DIR / "ethics_relig_sss_2024" / "extract_ethics_relig_sss_2024_repaged.txt",
    "history_sss_2007_2015": VAULT_DIR / "history_sss_2007_2015" / "extract_history_sss_2007_2015_repaged.txt",
    "music_sss_2024": VAULT_DIR / "music_sss_2024" / "extract_music_sss_2024_repaged.txt",
    "tl_sss_2007_2015": VAULT_DIR / "tl_sss_2007_2015" / "extract_tl_sss_2007_2015_repaged.txt",
    # S124 broader batch-3
    "chi_sss_guide_2021": VAULT_DIR / "chi_sss_guide_2021" / "extract_chi_sss_guide_2021_repaged.txt",
    "chi_lit_guide_2025": VAULT_DIR / "chi_lit_guide_2025" / "extract_chi_lit_guide_2025_repaged.txt",
    "eng_nat_sec_2025": VAULT_DIR / "eng_nat_sec_2025" / "extract_eng_nat_sec_2025_repaged.txt",
    "eng_jss_supp_2018": VAULT_DIR / "eng_jss_supp_2018" / "extract_eng_jss_supp_2018_repaged.txt",
    "ma_sss_diversity_2021": VAULT_DIR / "ma_sss_diversity_2021" / "extract_ma_sss_diversity_2021_repaged.txt",
    "ct_programming_pri_2020": VAULT_DIR / "ct_programming_pri_2020" / "extract_ct_programming_pri_2020_repaged.txt",
    "bafs_sss_2007_2020": VAULT_DIR / "bafs_sss_2007_2020" / "extract_bafs_sss_2007_2020_repaged.txt",
    "hmsc_sss_2007_2015": VAULT_DIR / "hmsc_sss_2007_2015" / "extract_hmsc_sss_2007_2015_repaged.txt",
    "dat_sss_2007_2015": VAULT_DIR / "dat_sss_2007_2015" / "extract_dat_sss_2007_2015_repaged.txt",
    "dat_sss_supp_2020": VAULT_DIR / "dat_sss_supp_2020" / "extract_dat_sss_supp_2020_repaged.txt",
    # S125 broader batch-4
    "ict_sss_2021": VAULT_DIR / "ict_sss_2021" / "extract_ict_sss_2021_repaged.txt",
    "chi_hist_jss_ncs_2019": VAULT_DIR / "chi_hist_jss_ncs_2019" / "extract_chi_hist_jss_ncs_2019_repaged.txt",
    "chi_hist_jss_bilingual_2019": VAULT_DIR / "chi_hist_jss_bilingual_2019" / "extract_chi_hist_jss_bilingual_2019_repaged.txt",
    "econ_sss_2025": VAULT_DIR / "econ_sss_2025" / "extract_econ_sss_2025_repaged.txt",
    "econ_sss_supp_2025": VAULT_DIR / "econ_sss_supp_2025" / "extract_econ_sss_supp_2025_repaged.txt",
    "geog_sss_supp_2022": VAULT_DIR / "geog_sss_supp_2022" / "extract_geog_sss_supp_2022_repaged.txt",
    "geog_sss_summary_2022": VAULT_DIR / "geog_sss_summary_2022" / "extract_geog_sss_summary_2022_repaged.txt",
    "geog_sss_update_brief": VAULT_DIR / "geog_sss_update_brief" / "extract_geog_sss_update_brief_repaged.txt",
    "arts_kla_guide_2017": VAULT_DIR / "arts_kla_guide_2017" / "extract_arts_kla_guide_2017_repaged.txt",
    "music_national_anthem_2024": VAULT_DIR / "music_national_anthem_2024" / "extract_music_national_anthem_2024_repaged.txt",
    # S125b broader batch-5
    "g24": VAULT_DIR / "g24" / "extract_g24_repaged.txt",
    "g29": VAULT_DIR / "g29" / "extract_g29_repaged.txt",
    "sci_jss_framework_2025": VAULT_DIR / "sci_jss_framework_2025" / "extract_sci_jss_framework_2025_repaged.txt",
    "pe_sss_2023": VAULT_DIR / "pe_sss_2023" / "extract_pe_sss_2023_repaged.txt",
    "edbcm183_2023_values_edu": VAULT_DIR / "edbcm183_2023_values_edu" / "extract_edbcm183_2023_values_edu_repaged.txt",
    "sec_curr_guide_2017_booklet_6a": VAULT_DIR / "sec_curr_guide_2017_booklet_6a" / "extract_sec_curr_guide_2017_booklet_6a_repaged.txt",
    "edbcm58_2024_pri_science": VAULT_DIR / "edbcm58_2024_pri_science" / "extract_edbcm58_2024_pri_science_repaged.txt",
    "pri_science_cert_course_list": VAULT_DIR / "pri_science_cert_course_list" / "extract_pri_science_cert_course_list_repaged.txt",
    "edbcm57_2024_pri_science": VAULT_DIR / "edbcm57_2024_pri_science" / "extract_edbcm57_2024_pri_science_repaged.txt",
    "edbcm243_2024_pri_science": VAULT_DIR / "edbcm243_2024_pri_science" / "extract_edbcm243_2024_pri_science_repaged.txt",
    # S125c broader batch-6
    "g15": VAULT_DIR / "g15" / "extract_g15_repaged.txt",
    "edbcm98_2024_pri_science": VAULT_DIR / "edbcm98_2024_pri_science" / "extract_edbcm98_2024_pri_science_repaged.txt",
    # S129 batch-7 content refresh (music + va P1-S6 only; arts_kla_guide_2017 reuses batch-4 PILOT_OUT entry)
    "music_p1_s6_2024": VAULT_DIR / "music_p1_s6_2024" / "extract_music_p1_s6_2024_repaged.txt",
    "va_p1_s6_2024": VAULT_DIR / "va_p1_s6_2024" / "extract_va_p1_s6_2024_repaged.txt",
    # S132 Phase 3b: 6 stale Vanilla-preserved
    "va_sss_2015": VAULT_DIR / "va_sss_2015" / "extract_va_sss_2015_repaged.txt",
    "ethics_relig_sss_2007_2019": VAULT_DIR / "ethics_relig_sss_2007_2019" / "extract_ethics_relig_sss_2007_2019_repaged.txt",
    "music_sss_2015": VAULT_DIR / "music_sss_2015" / "extract_music_sss_2015_repaged.txt",
    "econ_sss_2007_2015": VAULT_DIR / "econ_sss_2007_2015" / "extract_econ_sss_2007_2015_repaged.txt",
    "econ_sss_supp_2015": VAULT_DIR / "econ_sss_supp_2015" / "extract_econ_sss_supp_2015_repaged.txt",
    "bafs_sss_2007_2015": VAULT_DIR / "bafs_sss_2007_2015" / "extract_bafs_sss_2007_2015_repaged.txt",
    # S135 Phase 3a #3: NEW source backfill (西史初中)
    "history_jss_2019": VAULT_DIR / "history_jss_2019" / "extract_history_jss_2019_repaged.txt",
    # S135 Phase 3c: NEW source backfill (edbc197/2024 通函)
    "edbc197_2024_ph_pri": VAULT_DIR / "edbc197_2024_ph_pri" / "extract_edbc197_2024_ph_pri_repaged.txt",
    # S138 SEN data-gap backfill: 《特殊學校課程指引》(2024)
    "g10": VAULT_DIR / "g10" / "extract_g10_repaged.txt",
    # S138 SEN data-gap backfill: 《全校參與模式融合教育運作指南》(2026-01)
    "g19": VAULT_DIR / "g19" / "extract_g19_repaged.txt",
    # (S238 content-refresh entries are appended after this dict — see REFRESH_S238.)
    # S141 SEN-adjacent backfill: 《為有特殊教育需要學生提供校內考試特別安排》(2025-09)
    "sen_exam_arrangements_2025": VAULT_DIR / "sen_exam_arrangements_2025" / "extract_sen_exam_arrangements_2025_repaged.txt",
}

# S238 freshness content refresh (Leonard approved): upstream published new editions of
# g19 (2026-09), supply_teacher_guide (2026-07) and perf_indicators_2022 (2026 update).
# For a REFRESH the "legacy" file is the current repaged extract itself, so its header
# (title / fact_type / topic_tags / url) carries forward and the old text is backed up to
# dev/init_backup/<ts>/ before being replaced. (g19's original stub seed extract_g19.txt
# no longer exists; without this its header would collapse to "# source_id: g19" only.)
REFRESH_S238 = ["g19", "supply_teacher_guide", "perf_indicators_2022"]
for _sid in REFRESH_S238:
    _cur = VAULT_DIR / _sid / f"extract_{_sid}_repaged.txt"
    PILOT_LEGACY[_sid] = [_cur]
    PILOT_OUT[_sid] = _cur

# S249 content refresh (Leonard approved): upstream PDFs changed (freshness #77).
# Same shape as REFRESH_S238 — the current extract is both the header source and
# the file being replaced; sources still on the un-repaged name move to _repaged.
REFRESH_S249 = ["g23", "music_p1_s6_2024", "debp_ai_examples",
                "debp_blueprint", "pri_science_cert_course_list"]
for _sid in REFRESH_S249:
    _out = VAULT_DIR / _sid / f"extract_{_sid}_repaged.txt"
    _old = VAULT_DIR / _sid / f"extract_{_sid}.txt"
    PILOT_LEGACY[_sid] = [_out if _out.exists() else _old]
    PILOT_OUT[_sid] = _out

# S259 content refresh (Leonard approved dry-run): EDB revised 10 maths curriculum
# documents in 2026-11 (mathematical modelling; Issues #157/#158). Same shape as
# REFRESH_S249. url_primary in the registry already points at the 202611 editions;
# the carried-forward `# url:` header must be updated to match before cb3_b2.
REFRESH_S259 = ["ma_kla_guide_2017", "ma_sss_cag_2017", "ma_pri_content_2017",
                "ma_jss_content_2017", "ma_sss_content_2017", "ma_pri_curric_s2_2020",
                "ma_jss_curric_2020", "ma_sss_curric_comp_2021",
                "ma_sss_curric_m1_2018", "ma_sss_curric_m2_2018"]
for _sid in REFRESH_S259:
    _out = VAULT_DIR / _sid / f"extract_{_sid}_repaged.txt"
    _old = VAULT_DIR / _sid / f"extract_{_sid}.txt"
    PILOT_LEGACY[_sid] = [_out if _out.exists() else _old]
    PILOT_OUT[_sid] = _out

# S242 cover-title refresh (Leonard approved, Issue #72): sdp_guide now points at the
# 2026-09 aided-school edition (the 2010 URL is 404); iit_ai_framework_2026 was replaced
# in place upstream on 2026-10-14. iit had a non-repaged extract, so it moves to _repaged.
PILOT_LEGACY["sdp_guide"] = [VAULT_DIR / "sdp_guide" / "extract_sdp_guide_repaged.txt"]
PILOT_OUT["sdp_guide"] = VAULT_DIR / "sdp_guide" / "extract_sdp_guide_repaged.txt"
PILOT_LEGACY["iit_ai_framework_2026"] = [
    VAULT_DIR / "iit_ai_framework_2026" / "extract_iit_ai_framework_2026.txt"]
PILOT_OUT["iit_ai_framework_2026"] = (
    VAULT_DIR / "iit_ai_framework_2026" / "extract_iit_ai_framework_2026_repaged.txt")


def fetch_pdf(url: str) -> bytes:
    """Fetch PDF via urllib; fall back to unverified SSL only if Mac
    Python.framework lacks the CA bundle (matches §D.7 known pattern).
    NB: EDB PDF filenames often contain literal spaces (e.g. "C&A Guide
    2022-chi.pdf"). urllib.request.Request rejects raw spaces as control
    chars, so quote() the path segment before constructing the request.
    safe="/%" preserves path separators and any existing percent-encoding
    that the registry may already carry."""
    sp = urlsplit(url)
    url = urlunsplit((sp.scheme, sp.netloc, quote(sp.path, safe="/%"),
                      sp.query, sp.fragment))
    req = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0 repage_pdfs/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return r.read()
    except (ssl.SSLError, urllib.error.URLError) as e:
        # Mac py.framework SSL CA fallback. Acceptable for read-only public PDF
        # fetch from EDB (no creds in flight, content integrity not safety-critical
        # since we'll measure chunk counts + spot-check downstream).
        print(f"    (ssl fallback after: {e})", file=sys.stderr)
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        with urllib.request.urlopen(req, timeout=300, context=ctx) as r:
            return r.read()


def get_source_url(sid: str) -> str:
    reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
    src_list = reg.get("sources", reg) if isinstance(reg, dict) else reg
    for s in (src_list if isinstance(src_list, list) else []):
        if (s.get("id") or s.get("source_id")) == sid:
            return s.get("url_primary") or s.get("url") or ""
    return ""


def load_existing_header(path: Path) -> str:
    if not path or not path.exists():
        return ""
    text = path.read_text(encoding="utf-8")
    m = HEADER_RE.match(text)
    return m.group(0) if m else ""


def extract_paged(pdf_bytes: bytes) -> tuple[str, int]:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        raise SystemExit("PyMuPDF missing. pip3 install pymupdf --break-system-packages")
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    n = doc.page_count
    parts = []
    for i, page in enumerate(doc, start=1):
        parts.append(f"=== Page {i} ===")
        parts.append(page.get_text("text").rstrip())
    body = "\n".join(parts)
    doc.close()
    return body, n


def process_source(sid: str, write: bool, ts: str) -> dict:
    if sid not in PILOT_LEGACY:
        return {"sid": sid, "status": "skip", "reason": "not in pilot set"}

    url = get_source_url(sid)
    if not url:
        return {"sid": sid, "status": "fail", "reason": "no url_primary in registry"}

    print(f"\n[{sid}] url_primary = {url}", flush=True)
    print(f"  ↓ fetching ...", flush=True)
    try:
        data = fetch_pdf(url)
    except Exception as e:
        return {"sid": sid, "status": "fail", "reason": f"fetch: {e}"}
    print(f"  ✓ downloaded {len(data) / 1e6:.2f} MB")

    try:
        body, n_pages = extract_paged(data)
    except Exception as e:
        return {"sid": sid, "status": "fail", "reason": f"extract: {e}"}

    markers = len(PAGE_RE.findall(body))
    print(f"  ✓ extracted {n_pages} pages, {len(body):,} chars, "
          f"{markers} markers (expect {n_pages})")

    legacy = [p for p in PILOT_LEGACY[sid] if p.exists()]
    legacy_bytes = sum(p.stat().st_size for p in legacy)
    legacy_chars = 0
    legacy_markers = 0
    for p in legacy:
        ptxt = p.read_text(encoding="utf-8")
        legacy_chars += len(ptxt)
        legacy_markers += len(PAGE_RE.findall(ptxt))
    print(f"  legacy: {len(legacy)} file(s), {legacy_chars:,} chars "
          f"({legacy_bytes:,} bytes UTF-8), {legacy_markers} markers")

    header = load_existing_header(legacy[0]) if legacy else f"# source_id: {sid}\n"
    annot = (f"# repaged_at: {ts}\n"
             f"# repaged_pages: {n_pages}\n"
             f"# pipeline: repage_pdfs.py (PyMuPDF page-by-page + === Page N === markers)\n")
    sep = "# " + "=" * 60 + "\n"
    full = header + annot + sep + "\n" + body + "\n"

    out = PILOT_OUT[sid]

    if not write:
        print(f"  DRY-RUN: would backup {len(legacy)} legacy → "
              f"{legacy[0].parent.name}/_pre_repage_{ts}/" if legacy else
              "  DRY-RUN: no legacy to back up")
        print(f"  DRY-RUN: would write → {out.relative_to(REPO_ROOT)} "
              f"({len(full):,} chars, {markers} markers)")
        return {"sid": sid, "status": "dry-run-ok",
                "pages": n_pages, "markers": markers,
                "chars": len(full), "legacy_files": len(legacy),
                "legacy_chars": legacy_chars}

    # Write path. NB: backup dir MUST live outside dev/vault/ tree because
    # build_wiki_index.load_vault_sources() uses VAULT_DIR.rglob("*.txt") which
    # would otherwise load the backups as ghost vault entries (collides with
    # active source_id). Use §5.a-compliant dev/init_backup/<ts>/ location.
    if legacy:
        bdir = REPO_ROOT / "dev" / "init_backup" / ts / "cb3c_pilot_legacy" / sid
        bdir.mkdir(parents=True, exist_ok=True)
        for f in legacy:
            shutil.copy2(f, bdir / f.name)
            f.unlink()
            print(f"  ⇒ backed up + removed {f.relative_to(REPO_ROOT)}")
        print(f"  ⇒ backup dir: {bdir.relative_to(REPO_ROOT)}")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(full, encoding="utf-8")
    print(f"  ✓ wrote {out.relative_to(REPO_ROOT)} ({len(full):,} chars)")
    return {"sid": sid, "status": "written",
            "pages": n_pages, "markers": markers,
            "chars": len(full), "legacy_files": len(legacy),
            "legacy_chars": legacy_chars}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="sag_2025_11,g06,g26",
                    help="comma-separated source_ids (pilot subset)")
    ap.add_argument("--write", action="store_true",
                    help="actually mutate vault extracts (default = dry-run)")
    args = ap.parse_args()

    ids = [s.strip() for s in args.only.split(",") if s.strip()]
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_UTC")
    mode = "WRITE" if args.write else "DRY-RUN"
    print("=" * 74)
    print(f"repage_pdfs.py — {mode} — sources: {ids}")
    print("=" * 74)

    results = []
    for sid in ids:
        results.append(process_source(sid, args.write, ts))

    print("\n" + "=" * 74)
    print("SUMMARY")
    print("=" * 74)
    for r in results:
        if r["status"] in ("written", "dry-run-ok"):
            print(f"  {r['sid']:<18} {r['status']:<12} "
                  f"pages={r['pages']:>4} markers={r['markers']:>4} "
                  f"new_chars={r['chars']:>10,} "
                  f"legacy={r['legacy_files']}f/{r['legacy_chars']:>8,}c")
        else:
            print(f"  {r['sid']:<18} {r['status']:<12} {r.get('reason','')}")
    ok = sum(1 for r in results if r["status"] in ("written", "dry-run-ok"))
    print(f"\n{ok}/{len(results)} ok ({mode}).")


if __name__ == "__main__":
    main()
