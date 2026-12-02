#!/usr/bin/env bash
# Test-only setup: retain production constraints on the tables this module writes.
set -euo pipefail
backend=$(cd "$(dirname "$0")/.." && pwd)
node - <<'JS'
const url = new URL(process.env.TEST_CENTER_DATABASE_URL || '')
if (url.hostname !== '127.0.0.1' || url.pathname !== '/test_center_test') {
  throw new Error('dedicated local test database required')
}
JS
schema_root=$(mktemp -d "${TMPDIR:-/tmp}/test-center-schema.XXXXXX")
trap 'rm -rf -- "$schema_root"' EXIT
node - "$backend" "$schema_root" <<'JS'
const fs = require('node:fs')
const [backend, output] = process.argv.slice(2)
const schema = fs.readFileSync(`${backend}/prisma/schema.prisma`, 'utf8')
fs.writeFileSync(`${output}/baseline.prisma`, schema
  .replace(/\nmodel ProductAnalytics\w+ \{[\s\S]*?\n\}/g, '')
  .replace(/^\s+productAnalyticsEvents\s+ProductAnalyticsEvent[^\n]+\n/gm, '')
  .replace(/\nmodel TestCenter\w+ \{[\s\S]*?\n\}/g, '')
  .replace(/^\s+testCenter\w+\s+TestCenter[^\n]+\n/gm, ''))
// db push cannot install SQL CHECK constraints. Read the authoritative migration
// instead of duplicating its allowed states in a permissive test-only schema.
const migration = fs.readFileSync(`${backend}/prisma/migrations/20260830310000_add_question_authoring_phase_a/migration.sql`, 'utf8')
const check = migration.match(/ALTER TABLE "questions" ADD CONSTRAINT "questions_authoring_state_check"[^;]+;/)
if (!check) throw new Error('question authoring migration constraint missing')
fs.writeFileSync(`${output}/authoring-check.sql`, check[0])
JS
DATABASE_URL="$TEST_CENTER_DATABASE_URL" "$backend/node_modules/.bin/prisma" db push --schema "$schema_root/baseline.prisma" --skip-generate >/dev/null
psql "$TEST_CENTER_DATABASE_URL" -X -v ON_ERROR_STOP=1 \
  -f "$schema_root/authoring-check.sql" \
  -f "$backend/prisma/migrations/20260921100000_test_center/migration.sql" \
  -f "$backend/prisma/migrations/20260921120000_add_product_analytics/migration.sql" \
  -f "$backend/prisma/migrations/20260921130000_add_product_usage_timing/migration.sql" \
  -f "$backend/prisma/migrations/20260922130000_add_test_center_product_analytics/migration.sql" \
  -f "$backend/prisma/migrations/20261024210000_product_analytics_experience_timing/migration.sql" \
  -f "$backend/prisma/migrations/20261201160000_freeze_test_center_versions/migration.sql" >/dev/null
