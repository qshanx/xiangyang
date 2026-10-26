# fixed-browser

修复后实际 Controller、PostgreSQL 和 Chromium；仅上游模型响应合成，业务 API 不伪造。

原日志 `.runtime/local-ci/20261026-191724-57072/core-learning-browser-postgres.log`；SHA256 `cf641930d21dd46e700301d0067f276182ba6d6a6d5badb28ea1dfed05ba1408`。以下完整保留原日志，未筛选通过行。

````text
The files belonging to this database system will be owned by user "daoer".
This user must also own the server process.

The database cluster will be initialized with locale "C.UTF-8".
The default database encoding has accordingly been set to "UTF8".
The default text search configuration will be set to "english".

Data page checksums are disabled.

fixing permissions on existing directory /tmp/xiangyang-core-ci.wFsRoL ... ok
creating subdirectories ... ok
selecting dynamic shared memory implementation ... posix
selecting default max_connections ... 100
selecting default shared_buffers ... 128MB
selecting default time zone ... Asia/Shanghai
creating configuration files ... ok
running bootstrap script ... ok
performing post-bootstrap initialization ... ok
syncing data to disk ... ok

Success. You can now start the database server using:

    pg_ctl -D /tmp/xiangyang-core-ci.wFsRoL -l logfile start

waiting for server to start.... done
server started
npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "natural_conversation", schemas "public, rag, telemetry" at "127.0.0.1:63737"

🚀  Your database is now in sync with your Prisma schema. Done in 781ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "learning_projects_test", schemas "public, rag, telemetry" at "127.0.0.1:63737"

🚀  Your database is now in sync with your Prisma schema. Done in 777ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "coach_agent_browser", schemas "public, rag, telemetry" at "127.0.0.1:63737"

🚀  Your database is now in sync with your Prisma schema. Done in 907ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "photo_agent_browser_test", schemas "public, rag, telemetry" at "127.0.0.1:63737"

🚀  Your database is now in sync with your Prisma schema. Done in 1.29s

TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 23110.9835
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 5460.234541
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 28911.258458
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
TAP version 13
# [Nest] 69227  - 10/26/2026, 7:19:24 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 28490.857292
  type: 'test'
  ...
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 56355.906333
Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning

````
