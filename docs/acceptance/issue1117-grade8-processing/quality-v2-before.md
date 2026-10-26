# AC-13 target-failing baseline
# Runtime source: d2316facad75c761bb5d8b2d617556c9f5f5f994
# Test source: 4117096157a2829dce907bb31b1c0b601cff61e2
# Command: cd backend && node --test --require ts-node/register test/document-version-quality-review.service.spec.ts
TAP version 13
# Subtest: quality gate records references but not sampled textbook text when Gateway approves
ok 1 - quality gate records references but not sampled textbook text when Gateway approves
# Subtest: quality gate rejects low-confidence output and fails closed when Gateway is unavailable
ok 2 - quality gate rejects low-confidence output and fails closed when Gateway is unavailable
# Subtest: quality gate distinguishes source-grounded AI summaries from textbook quotations
not ok 3 - quality gate distinguishes source-grounded AI summaries from textbook quotations
  ---
  failureType: 'testCodeFailure'
  error: |-
    The input did not match the regular expression /不得仅因.*AI整理.*拒绝/. Input:

    '你是教材入库质量门禁。只输出 JSON：{"approved":boolean,"lowConfidence":boolean,"failureCode":string|null,"reasons":string[]}。若公式、图表、版式、阅读顺序或关键文本无法可靠用于教学，approved=false；不确定时 lowConfidence=true 且 approved=false。'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  operator: 'match'
  ...
# Subtest: quality gate fails closed before model review when an AI summary has no resolvable source grounding
not ok 4 - quality gate fails closed before model review when an AI summary has no resolvable source grounding
  ---
  failureType: 'testCodeFailure'
  error: 'Missing expected rejection.'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  operator: 'rejects'
  ...
1..4
# tests 4
# suites 0
# pass 2
# fail 2
# cancelled 0
# skipped 0
# todo 0
# exit 1
