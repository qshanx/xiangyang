# Photo Study Latency Contract

Issue: #1035. This work applies to the existing photo study page and the existing AI call statistics page. The four learning steps, question content, answer checks, and collection state stay as they are. This change adds no new statistics table and does not deploy to production.

| ID | Acceptance rule | Check |
| --- | --- | --- |
| AC-01 | A learning map stream records browser wait time, server wait time, and model attempt time with one trace ID. It records success, failure, or cancellation and the first nonempty text when one arrives. A metrics report failure does not change the learning result. | Real browser with controlled model, real controller, and isolated PostgreSQL; query all three rows by trace. |
| AC-02 | A text chat stream records the same three layers with one trace ID. A failed metrics endpoint does not change the saved chat result. | Real browser with controlled model, real controller, and isolated PostgreSQL; fail only the metrics request and read back the chat. |
| AC-03 | A client report needs an owned photo session. It accepts only the defined stage, result, message class, UUID trace, and bounded time fields. One operation and trace ID produce one client row. No prompt, answer, image, credential, or raw error is stored in metric details. | Validation unit test and isolated PostgreSQL HTTP checks for an owner, another student, and a duplicate report. |
| AC-04 | Automatic photo question location uses `photo_question_locate`. Per-question photo recognition uses `photo_question_recognize`. Existing wrong-question upload recognition keeps `recognition`. The admin AI call page can filter and label the two photo operations. | Focused model metric tests and admin statistics build. |

The controlled model in these checks proves the request path and storage contract. It does not prove production model speed or visual accuracy. Historical calls have no new timing data.
