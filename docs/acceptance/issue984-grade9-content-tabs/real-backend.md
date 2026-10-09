# AC-05 real isolated backend and browser evidence

2026-10-09: exclusive lease `issue:984`, instance `issue984-tabs-20261009-b`. Full deployment used only `bash scripts/local-staging.sh sync/start --owner issue:984`. Database is `xiangyang_staging`; loopback ports PG 55497, Nest 3047, Vue 5247, OCR 3247. Snapshot SHA256 `1a34eb329e39d2f650b17ba8415309eb4a58f1881a758227883d795fc34c5e15`, restored at `2026-10-09T06:03:30.077Z`. No other lease or production database was overwritten.

The legacy expect/keychain snapshot transport failed. The hook now supports the existing executable SSH_ASKPASS when explicitly forced, retaining strict known-host checks and the default transport. The 334MiB snapshot was hash-checked before restore. Existing staging controls passed 17/17 with no skips; bash syntax passed. Initial build failed TS2742 because node_modules pointed into the older release checkout. A lockfile-matching dependency copy under this task's standard backend/node_modules resolved it; the hook then built and started successfully. No unrelated business types or other checkout clients changed.

A dedicated local QA user exists only in this isolated database. Real bcrypt authentication through auth/login issued a valid session; no forged JWT. The existing verified-import endpoint received KB70, target document519, teacher_reviewable, fixed PDF2845 and revised manifest5fd1. It created local document-version:519:4. Retries reused the receipt, avoiding duplicate imports. Production was not written.

HTTP command: `node /private/tmp/grade9-tabs-real-http.mjs`, final exit0. Assertions check real login/me, complete detail source hashes, three points with two core references each, 20 blocks, 16 questions, all original PDF56,137,394 bytes and SHA, and stale-batch rejection. Earlier private failures are retained: the harness initially required POST code200 instead of valid201, then exceeded the actual pageSize1-20 limit; it now uses20 and hasMore. Neither failure changed business APIs or repeated the import. Original PDF bytes and credentials are absent from review inputs.

Browser command: `node /private/tmp/grade9-tabs-real-browser.mjs`, final exit0. Actual admin form login and teacher route; no business API interception or substitute data. Checks include six definition activities and six exercises, one original example solution, selecting that solution and opening PDF page10, and the unified record containing the revised manifest hash. Initial harness navigation ran before the SPA form mounted; waiting for the actual node resolved it, with the failed log retained. Widths320/390/430/1024/1440 cover closed, scrolled and open comparison layouts with no overflow or page error.

The masked screenshots now come from this actual backend session. All textbook prose, answers, figures, OCR and source records have opaque masks. Unmasked images remain private; mock screenshots remain separate component evidence. canPass=true means the fixed source is readable; reviewStatus remains pending. No teacher approval, scoring-state change, production page, actual model or RAG citation acceptance is claimed. Legacy protected paths retain their separate13/13 regression evidence.

Raw safe command outputs follow.

```json
{
  "checkedAt": "2026-10-09T06:09:12.059Z",
  "environment": "isolated local staging",
  "database": "xiangyang_staging",
  "ports": {
    "database": 55497,
    "backend": 3047,
    "frontend": 5247
  },
  "pointId": 1464,
  "courseId": 78,
  "documentId": 519,
  "versionRef": "document-version:519:4",
  "manifestHash": "5fd1d01061e4baf053f02616db080255e177ef88217089223c2b2006ed84513f",
  "pdfHash": "28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75",
  "pdfBytes": 56137394,
  "counts": {
    "knowledgePoints": 3,
    "blocks": 20,
    "questions": 16
  },
  "sourceBatchId": "grade9-upper-math-structured-v2-20261008",
  "canPass": true,
  "reviewStatus": "pending",
  "steps": [
    "real staging authentication",
    "official local versioned verified-import",
    "real point detail returns revised structured content",
    "real PDF HTTP bytes match fixed original",
    "stale source batch refused"
  ],
  "productionWritten": false,
  "modelTested": false
}
```

```json
{
  "checkedAt": "2026-10-09T07:09:42.830Z",
  "environment": "isolated local staging",
  "businessApiInterception": false,
  "actualBrowserLogin": true,
  "checks": [
    "actual admin login and course 78 reader, no API interception",
    "real imported activities, exercises, original example solution",
    "theme focus on source actions, summary, reading panel and internal combobox",
    "actual PDF source response and selected solution page, unified OCR record",
    "real backend UI and current-theme keyboard focus width 320 closed/scrolled/source, no overflow; sidebar fully closed and visible controls hit-tested",
    "real backend UI and current-theme keyboard focus width 390 closed/scrolled/source, no overflow; sidebar fully closed and visible controls hit-tested",
    "real backend UI and current-theme keyboard focus width 430 closed/scrolled/source, no overflow; sidebar fully closed and visible controls hit-tested",
    "real backend UI and current-theme keyboard focus width 1024 closed/scrolled/source, no overflow; sidebar fully closed and visible controls hit-tested",
    "real backend UI and current-theme keyboard focus width 1440 closed/scrolled/source, no overflow; sidebar fully closed and visible controls hit-tested"
  ],
  "pageErrors": [],
  "actualResponses": [
    {
      "path": "/api/courses-admin/textbook-reviews",
      "status": 200
    },
    {
      "path": "/api/courses-admin/textbook-reviews/points/1464",
      "status": 200
    },
    {
      "path": "/api/courses-admin/textbook-reviews/points/1464/structured-source-file",
      "status": 200
    }
  ],
  "productionPage": false
}
```

Follow-up to 94527a74 independent review: first 320px screenshots were captured during the shared navigation closing transition. The final real browser run explicitly waits for `.sidebar.getBoundingClientRect().right <= 1` on mobile, waits for select popup dismissal, and hit-tests visible reading actions and tabs against elementFromPoint. Horizontally scrollable desktop tabs are sampled inside the tablist clipping rectangle; offscreen portions are not reported as covered UI. Final command exit0, all five widths pass. Stable masked screenshots replace the transitional images. No application code or imported data changed. Original failed reports remain private. The 94527a74 partial CI was cancelled with exit143 during review evidence correction; it issued no proof.

Final follow-up to b9e22e03: Spec passed, Standards required theme focus for the new chapter control. A scoped token override now covers chapter, source entry, PDF and source-page actions; the text page button selector wins Element Plus focus styling. Browser regression checks actual keyboard focus-visible, solid outline, width and resolved theme color. The minimal regression and actual-backend five-width replay both exit0; final screenshots/hashes reflect this code. The intermediate text-button specificity failure remains private. b9e22e03 partial CI was cancelled exit143 before issuing proof; it is not a successful baseline.

Final follow-up to a7ee0b49: Spec passed; Standards found missing-figure branches outside the per-action focus selector list. This page now replaces the legacy native-control hardcoded focus color with the theme token and applies one page-local Element Plus focus rule. It is not a site-wide change. The regression now exercises absent point/block/question/solution figures and the native PDF close action, in addition to source, PDF, page and mobile chapter actions. Minimal browser1/1 with zero skips and actual-backend five-width replay both exit0. No code CI was started while this final correction was in progress.

Final follow-up to 8fc65e2b: Spec passed; Standards identified the native record summary and focusable tabpanel. The fallback now covers every focus-visible descendant within this page using Vue deep scoping, including component internals and rich-text links. The local Element Plus priority rule remains; existing inset tab styling is retained. Keyboard style regression explicitly covers summary, tabpanel and the internal combobox alongside all image/action branches. Minimal1/1 zero skips and final actual-backend five-width replay both exit0; final source and stable screenshot hashes updated. No long CI was started before this correction.

Post-review main drift: both 990a941a axes passed, but the entry rejected the receipt because main changed. Merged main eb87cd44 (unrelated photo image transfer) at df6fcfb2 without conflicts. Restarted the owned staging through the same hook, retaining snapshot/data. Real auth/detail/PDF readback repeated successfully against this rebuilt backend; existing import519:4 was reused, not repeated. UI and ingestion handler code are unchanged; existing five-width visuals remain valid.

```json
{
  "checkedAt": "2026-10-09T08:21:55.022Z",
  "environment": "isolated local staging",
  "database": "xiangyang_staging",
  "ports": {
    "database": 55497,
    "backend": 3047,
    "frontend": 5247
  },
  "pointId": 1464,
  "courseId": 78,
  "documentId": 519,
  "versionRef": "document-version:519:4",
  "manifestHash": "5fd1d01061e4baf053f02616db080255e177ef88217089223c2b2006ed84513f",
  "pdfHash": "28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75",
  "pdfBytes": 56137394,
  "counts": {
    "knowledgePoints": 3,
    "blocks": 20,
    "questions": 16
  },
  "sourceBatchId": "grade9-upper-math-structured-v2-20261008",
  "canPass": true,
  "reviewStatus": "pending",
  "steps": [
    "real staging authentication",
    "official local versioned verified-import",
    "real point detail returns revised structured content",
    "real PDF HTTP bytes match fixed original",
    "stale source batch refused"
  ],
  "productionWritten": false,
  "modelTested": false
}
```
