# AC-13 target-passing result
# Runtime and test source: 4117096157a2829dce907bb31b1c0b601cff61e2
# Command: cd backend && node --test --require ts-node/register test/document-version-quality-review.service.spec.ts
TAP version 13
# Subtest: quality gate records references but not sampled textbook text when Gateway approves
ok 1 - quality gate records references but not sampled textbook text when Gateway approves
# Subtest: quality gate rejects low-confidence output and fails closed when Gateway is unavailable
ok 2 - quality gate rejects low-confidence output and fails closed when Gateway is unavailable
# Subtest: quality gate distinguishes source-grounded AI summaries from textbook quotations
ok 3 - quality gate distinguishes source-grounded AI summaries from textbook quotations
# Subtest: quality gate fails closed before model review when an AI summary has no resolvable source grounding
ok 4 - quality gate fails closed before model review when an AI summary has no resolvable source grounding
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1848.573416
# exit 0
