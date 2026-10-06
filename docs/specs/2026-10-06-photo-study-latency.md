# Photo Study Latency Contract

Issue: #1035. Status: implementation contract for this PR. The existing photo study page, AI call statistics page, and `ai_call_metrics` table are the approved paths.

## Problem Statement

The photo study learning map and text chat can feel slow, but current metrics cannot show whether the wait came from the browser, server, or model. Automatic photo question location and per-question recognition also share a broad recognition label, so operators cannot tell them apart.

## Solution

Record one trace across the browser, server, and each model attempt for learning map and text chat streams. Record browser wait stages and first content time. Record automatic question location and per-question recognition as distinct operations. Show these operations on the existing admin AI call page.

## User Stories

- As a student, I can still complete a photo study learning map or chat when a timing report fails.
- As an operator, I can find the three timing layers for one map or chat request and tell photo location from photo recognition.

## Acceptance Criteria

| ID | User function and minimum guarantee | Protected behavior and reuse decision |
| --- | --- | --- |
| AC-01 | A student starts a learning map from the existing photo study page. One trace joins browser, server, and model timing rows. Each row has an outcome and elapsed time; first nonempty content time is present when text arrives. | The map still renders and persists when the timing endpoint fails. Use the existing map stream, page, and `ai_call_metrics`; do not add a statistics table. |
| AC-02 | A student sends a text chat from the same page, including an active practice round. One trace joins browser, server, and model timing rows; each row records its own observed outcome and elapsed time. Streamed text records first nonempty content; an active-practice request records response headers and complete response time without a model first-frame claim. | The student and assistant turns persist when the timing endpoint fails. Stop, retry, and saved draft behavior remain available. Use the existing chat stream, practice action, and page. |
| AC-03 | An owned photo session accepts a bounded browser timing report once per operation and trace. | A second report does not create a row. A foreign student or invalid report cannot write a row. Metric details contain no prompt, answer, image, credential, or raw error. Use the existing session authorization and `ai_call_metrics`. |
| AC-04 | An operator can distinguish automatic photo location (`photo_question_locate`) from per-question photo recognition (`photo_question_recognize`) on the existing admin AI call page. | Wrong-question upload recognition remains `recognition`; existing filters and other operations remain usable. |

## Implementation Decisions

- Trace IDs are request-scoped UUIDs. A client report is best effort and cannot block the learning result.
- The server validates the owning session and bounded report fields. The database enforces one client row for each operation and trace.
- Timing values describe observed wait only; they do not score model accuracy.

## Testing Decisions and Verification Contract

The fixed sample is a synthetic photo session for question `2+3`, with expected map text `2+3=5`, chat input `我先计算两数之和`, and controlled assistant text containing `保留你的推理`. The browser checks use the real page, controller, and isolated PostgreSQL. The model response is controlled so timing, persistence, and failure behavior are deterministic. The sample does not claim production model speed or image recognition quality.

| Check | Identity, environment, preconditions | Steps and deterministic input | Pass and fail rule | Exception and recovery | Required layer and evidence |
| --- | --- | --- | --- | --- | --- |
| V-01 / AC-01 | Owning student; local browser, real API, isolated PostgreSQL; synthetic photo session at map step. | Start map for `2+3`; read map and three metric rows by trace. Repeat after removing saved map and return 503 only from the client map timing endpoint. | Pass: `2+3=5` is visible and saved; client, server, model rows share one trace, have success outcome, nonnegative elapsed and first content times. The 503 run also saves the map. Fail: missing row/time, split trace, lost map, or blocked step. | Refresh to restart the unsaved map; metric outage must leave the result usable. Cancellation of model stream records cancelled, not failed. | Browser + real API/DB; model attempt unit check. Record code SHA, test command, synthetic sample, raw TAP result, and DB assertions. |
| V-02 / AC-02 | Same owner and local stack; session at chat and active practice steps. | Send `我先计算两数之和`; read saved turns and three metric rows. Send `埋点失败仍完成回复` with only client chat timing endpoint at 503. Stop a held stream, then reload and retry. In active practice, send `这道题哪里需要检查？` and read its nonstream metric rows. Stop a held nonstream practice reply before the model completes, then sync saved progress. | Pass: student and assistant turns are saved; each request's three rows share one trace with nonnegative elapsed time and each row reports its own actual outcome; streamed success rows have first content time, nonstream browser row has response headers and full response time; outage does not drop reply; stopped stream rows say cancelled; stopped nonstream browser row says cancelled while completed server/model rows say success, and sync recovers the saved turn without a duplicate. Fail: missing reply, wrong trace/layer outcome, lost draft, or blocked recovery. | Timing endpoint failure, stop, reload, and retry are explicit checks. | Browser + real API/DB; record code SHA, sample, raw TAP result, saved turn and metric assertions. |
| V-03 / AC-03 | Owner and different student; isolated PostgreSQL with one synthetic session. | POST valid report twice with same operation/UUID trace; POST foreign-session and invalid values, including out-of-range time. Inspect rows and details. | Pass: one owner row, foreign and invalid requests rejected, no private question/chat/image/credential text in details. Fail: duplicate, foreign write, invalid write, or private data. | Duplicate report is idempotent; rejected report leaves study flow available. | Validation unit + real HTTP/DB; record code SHA, request sample, response codes, row count, raw test output. |
| V-04 / AC-04 | Operator view with synthetic operations; local frontend build and model metric tests. | Trigger controlled location, per-question recognition, and existing wrong-question recognition; inspect stored operation names and admin filter labels. | Pass: three operation names stay distinct and photo names are selectable/labeled. Fail: location or per-question call stored as generic recognition, or missing admin label. | Existing recognition data remains readable. | Model metric unit + frontend build and admin page browser check; record SHA, sample, raw outputs. |

An execution record is separate from this contract. It must state which checks passed, failed, or were not run, with the exact code SHA and raw test result. Local controlled-model checks do not prove production model speed or visual accuracy. Historical calls have no new timing data.

## Out of Scope

No production deployment, new statistics table, learning-step change, answer-check change, collection-state change, or historical timing backfill.

## Further Notes

The issue is the decision record. Any new product rule requires an issue update before it changes this contract.
