/**
 * overlayCacheRegression.ts (S249) — offline. The footnote overlay must (1) not refetch
 * inside the TTL, (2) serve the copy it holds while a stale refresh runs, (3) pick up the
 * new rows once that refresh lands, and (4) keep the old rows when a refresh fails.
 * S258: (5) a refresh reads a fingerprint first and skips the embedding-bearing read when
 * nothing changed, (6) catches a url-only change, (7) still reads in full every 6 hours.
 * No network: global fetch and Date.now are replaced.
 *
 *   npx tsx scripts/overlayCacheRegression.ts
 */
process.env.SUPABASE_URL = "https://example.invalid";
process.env.SUPABASE_ANON_KEY = "test";
process.env.OVERLAY_CACHE_TTL_MINUTES = "30";

let now = 1_000_000_000_000;
Date.now = () => now;

let calls = 0;      // full reads (with embeddings)
let fpCalls = 0;    // S258 fingerprint reads (no text, no embedding)
let mode: "v1" | "v2" | "fail" = "v1";
let rowUrl = "u";
// `hash` follows `text`, as it does in production (apply_footnote_corrections.py writes both);
// `url` is independent, as apply_url_overrides.py changes it alone.
const row = (text: string, sourceId = "s") => ({
  id: "footnote_fn_x", hash: `h:${text}`, text, source_id: sourceId, title: "t", url: rowUrl,
  topic: "general", content_type: "footnote_curated", fact_type: "policy", role: null,
  school_level: null, reference_year: null, embedding: "[1,0]",
});
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = String(input);
  const full = url.includes("embedding");
  if (full) calls += 1; else fpCalls += 1;
  if (mode === "fail") return new Response("boom", { status: 500 });
  const text = mode === "v1" ? "old $670,238" : "new $670,236";
  const r = row(text, url.includes("source_id=in.") ? "spot" : "s");
  const body = full ? r : Object.fromEntries(Object.entries(r).filter(([k]) => k !== "text" && k !== "embedding"));
  return new Response(JSON.stringify([body]), { status: 200 });
}) as typeof fetch;

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${name}`);
  if (!ok) failures += 1;
}
const settle = () => new Promise((r) => setTimeout(r, 20));

const { _loadFootnoteChunksForTest: load, _loadSpotlightChunksForTest: loadSpot, overlayCacheStatus } = await import("../src/lib/wikiRepository.js");
const origWarn = console.warn;
console.warn = () => undefined;

let rows = await load();
check("cold load fetches once", calls === 1 && rows[0].chunk.text.includes("670,238"));
rows = await load();
check("inside the TTL nothing is refetched", calls === 1);

mode = "v2";
now += 31 * 60_000;
rows = await load();
check("a stale read is answered from the held copy (no waiting)", rows[0].chunk.text.includes("670,238"));
await settle();
check("…and triggers one fingerprint read, then one full read because it changed", fpCalls === 1 && calls === 2);
rows = await load();
check("the next read sees the corrected row", rows[0].chunk.text.includes("670,236") && calls === 2);
check("/health reports when the footnotes were last read",
  overlayCacheStatus().footnote_loaded_at === new Date(now).toISOString());
const lastGoodRead = new Date(now).toISOString();

mode = "fail";
now += 31 * 60_000;
rows = await load();
await settle();
check("a failed refresh keeps the old rows", (await load())[0].chunk.text.includes("670,236"));
// S252 — /health used to show a made-up time here: the retry delay was implemented by
// overwriting the same stamp /health reports, so a failed refresh displayed "loaded 25
// minutes ago" although nothing had been loaded then.
check("a failed refresh does not change the reported last-read time",
  overlayCacheStatus().footnote_loaded_at === lastGoodRead);
check("…and /health says when the refresh failed",
  overlayCacheStatus().footnote_refresh_failed_at === new Date(now).toISOString());
const afterFail = calls;
await load();
check("…and is not retried on every request", calls === afterFail);
now += 6 * 60_000;
mode = "v1";
await load();
await settle();
check("…but is retried after the retry delay", calls === afterFail + 1);
check("a successful retry updates the last-read time and clears the failure",
  overlayCacheStatus().footnote_loaded_at === new Date(now).toISOString()
  && overlayCacheStatus().footnote_refresh_failed_at === null);

// ── S258: an unchanged overlay is confirmed by its fingerprint, not re-read ──
{
  const full0 = calls, fp0 = fpCalls;
  now += 31 * 60_000;
  await load(); await settle();
  check("S258: unchanged in the store → fingerprint only, no full read", calls === full0 && fpCalls === fp0 + 1);
  check("S258: …and the held copy counts as confirmed now",
    overlayCacheStatus().footnote_loaded_at === new Date(now).toISOString());
  await load();
  check("S258: …and is not checked again inside the TTL", fpCalls === fp0 + 1);

  rowUrl = "u#page=3";   // apply_url_overrides.py: url changes, hash does not
  now += 31 * 60_000;
  await load(); await settle();
  check("S258: a url-only change is caught by the fingerprint and re-read",
    calls === full0 + 1 && (await load())[0].chunk.url === "u#page=3");

  const full1 = calls;
  for (let i = 0; i < 12; i++) { now += 31 * 60_000; await load(); await settle(); }
  check("S258: a full read still happens at least every 6 hours", calls === full1 + 1);

  // spotlight overlay: same behaviour
  const sFull = calls;
  await loadSpot(["spot"]);
  check("S258 spotlight: cold load is a full read", calls === sFull + 1);
  const sFp = fpCalls;
  now += 31 * 60_000;
  await loadSpot(["spot"]); await settle();
  check("S258 spotlight: unchanged → fingerprint only", calls === sFull + 1 && fpCalls === sFp + 1);
  mode = "v2"; // (already v2 text) — change the url instead
  rowUrl = "u#page=4";
  now += 31 * 60_000;
  await loadSpot(["spot"]); await settle();
  check("S258 spotlight: a change → full read and new rows served",
    calls === sFull + 2 && (await loadSpot(["spot"]))[0].chunk.url === "u#page=4");
}

console.warn = origWarn;
console.log(failures === 0 ? "overlayCacheRegression: ALL PASS" : `overlayCacheRegression: ${failures} FAIL`);
process.exit(failures ? 1 : 0);
