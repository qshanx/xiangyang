CACHE MISS configuration (inputs-changed)
TAP version 13
# Subtest: the deployed DeepSeek route, non-thinking mode and both business entrances agree
ok 1 - the deployed DeepSeek route, non-thinking mode and both business entrances agree
  ---
  duration_ms: 0.557584
  type: 'test'
  ...
# Subtest: reject identity drift, new fallback, unapproved endpoint, bad key and route conflicts before writing
ok 2 - reject identity drift, new fallback, unapproved endpoint, bad key and route conflicts before writing
  ---
  duration_ms: 0.198625
  type: 'test'
  ...
# Subtest: actual provision CLI writes private config only, preserves unrelated settings and skips subsequent key access
ok 3 - actual provision CLI writes private config only, preserves unrelated settings and skips subsequent key access
  ---
  duration_ms: 43.939791
  type: 'test'
  ...
# Subtest: a changed default aborts without mutation and without printing provider errors or secrets
ok 4 - a changed default aborts without mutation and without printing provider errors or secrets
  ---
  duration_ms: 22.582791
  type: 'test'
  ...
# Subtest: actual release rollback restores both private configurations and the old gateway even before app switch
ok 5 - actual release rollback restores both private configurations and the old gateway even before app switch
  ---
  duration_ms: 61.753125
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 162.480959
TAP version 13
# Subtest: requires evidence, not a generic completed comment
ok 1 - requires evidence, not a generic completed comment
  ---
  duration_ms: 0.63475
  type: 'test'
  ...
# Subtest: accepts exact approved record with real path evidence
ok 2 - accepts exact approved record with real path evidence
  ---
  duration_ms: 0.402792
  type: 'test'
  ...
# Subtest: rejects body/title changes and edited record after approval
ok 3 - rejects body/title changes and edited record after approval
  ---
  duration_ms: 0.108417
  type: 'test'
  ...
# Subtest: rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
ok 4 - rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
  ---
  duration_ms: 0.564917
  type: 'test'
  ...
# Subtest: latest malformed or null record cannot fall back to old approval
ok 5 - latest malformed or null record cannot fall back to old approval
  ---
  duration_ms: 0.091667
  type: 'test'
  ...
# Subtest: rejects failed/skipped tests, remaining work and mock-only functional checks
ok 6 - rejects failed/skipped tests, remaining work and mock-only functional checks
  ---
  duration_ms: 0.100042
  type: 'test'
  ...
# Subtest: rejects local file evidence and self/cyclic immediate parent
ok 7 - rejects local file evidence and self/cyclic immediate parent
  ---
  duration_ms: 0.082792
  type: 'test'
  ...
# Subtest: cancellation requires reason, fresh human approval and not_planned closure
ok 8 - cancellation requires reason, fresh human approval and not_planned closure
  ---
  duration_ms: 0.05375
  type: 'test'
  ...
# Subtest: missing evidence reopens and always records a reason
ok 9 - missing evidence reopens and always records a reason
  ---
  duration_ms: 0.421083
  type: 'test'
  ...
# Subtest: failed trusted CI reopens even with human approval
ok 10 - failed trusted CI reopens even with human approval
  ---
  duration_ms: 0.316917
  type: 'test'
  ...
# Subtest: successful closure audits and updates parent once; duplicate delivery is idempotent
ok 11 - successful closure audits and updates parent once; duplicate delivery is idempotent
  ---
  duration_ms: 0.186917
  type: 'test'
  ...
# Subtest: read-only preflight provides body hash without any mutations
ok 12 - read-only preflight provides body hash without any mutations
  ---
  duration_ms: 0.045
  type: 'test'
  ...
# Subtest: already reopened issue never gets closed automatically
ok 13 - already reopened issue never gets closed automatically
  ---
  duration_ms: 0.03375
  type: 'test'
  ...
# Subtest: concurrent record replacement invalidates the original verification
ok 14 - concurrent record replacement invalidates the original verification
  ---
  duration_ms: 0.067375
  type: 'test'
  ...
# Subtest: PR numbers are ignored
ok 15 - PR numbers are ignored
  ---
  duration_ms: 0.030916
  type: 'test'
  ...
# Subtest: only explicit checklists, including checked and same-repo links
ok 16 - only explicit checklists, including checked and same-repo links
  ---
  duration_ms: 0.746875
  type: 'test'
  ...
# Subtest: discovers reverse parent from maintainer comments even if child omitted parents
ok 17 - discovers reverse parent from maintainer comments even if child omitted parents
  ---
  duration_ms: 0.468041
  type: 'test'
  ...
# Subtest: ignores outsider comments and checklist PR references
ok 18 - ignores outsider comments and checklist PR references
  ---
  duration_ms: 0.461208
  type: 'test'
  ...
# Subtest: native parent and descendants work without any Markdown
ok 19 - native parent and descendants work without any Markdown
  ---
  duration_ms: 0.216959
  type: 'test'
  ...
# Subtest: checked checkbox cannot replace actual state or acceptance
ok 20 - checked checkbox cannot replace actual state or acceptance
  ---
  duration_ms: 0.361083
  type: 'test'
  ...
# Subtest: valid acceptance and actual gate audit count as completed; body edits revoke it
ok 21 - valid acceptance and actual gate audit count as completed; body edits revoke it
  ---
  duration_ms: 0.503333
  type: 'test'
  ...
# Subtest: human text impersonating audit is not trusted
ok 22 - human text impersonating audit is not trusted
  ---
  duration_ms: 0.15675
  type: 'test'
  ...
# Subtest: reopened child reopens completed parent and refreshes single map comment
ok 23 - reopened child reopens completed parent and refreshes single map comment
  ---
  duration_ms: 0.525833
  type: 'test'
  ...
# Subtest: cancelled parent is not reopened as if delivered
ok 24 - cancelled parent is not reopened as if delivered
  ---
  duration_ms: 0.272375
  type: 'test'
  ...
# Subtest: cycles and cross-repository native children fail instead of silently completing
ok 25 - cycles and cross-repository native children fail instead of silently completing
  ---
  duration_ms: 0.80925
  type: 'test'
  ...
# Subtest: closed parent with its own approval is rejected for unfinished child
ok 26 - closed parent with its own approval is rejected for unfinished child
  ---
  duration_ms: 0.463834
  type: 'test'
  ...
# Subtest: graph API failure cannot accept a closed issue
ok 27 - graph API failure cannot accept a closed issue
  ---
  duration_ms: 0.1785
  type: 'test'
  ...
# Subtest: read-only map preflight never edits parent or child
ok 28 - read-only map preflight never edits parent or child
  ---
  duration_ms: 0.121042
  type: 'test'
  ...
# Subtest: removing a legacy task list clears stale map instead of retaining old blockers
ok 29 - removing a legacy task list clears stale map instead of retaining old blockers
  ---
  duration_ms: 0.22875
  type: 'test'
  ...
1..29
# tests 29
# suites 0
# pass 29
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 40.541
TAP version 13
# Subtest: CI binds success to a clean commit and fails closed after a failed rerun
ok 1 - CI binds success to a clean commit and fails closed after a failed rerun
  ---
  duration_ms: 51940.570166
  type: 'test'
  ...
# Subtest: composite deployment action delegates to the shared trusted-proof gate
ok 2 - composite deployment action delegates to the shared trusted-proof gate
  ---
  duration_ms: 0.31
  type: 'test'
  ...
# Subtest: reuses unchanged build and restores verified output when dist is lost or modified
ok 3 - reuses unchanged build and restores verified output when dist is lost or modified
  ---
  duration_ms: 11.014875
  type: 'test'
  ...
# Subtest: source additions, deletions, lock, schema, compiler settings and toolchain invalidate the build
ok 4 - source additions, deletions, lock, schema, compiler settings and toolchain invalidate the build
  ---
  duration_ms: 62.140417
  type: 'test'
  ...
# Subtest: frontend public assets, Vite config, build environment and env-file metadata invalidate
ok 5 - frontend public assets, Vite config, build environment and env-file metadata invalidate
  ---
  duration_ms: 75.138541
  type: 'test'
  ...
# Subtest: first frontend build can emit the Vite declaration without changing its source inputs
ok 6 - first frontend build can emit the Vite declaration without changing its source inputs
  ---
  duration_ms: 45.868625
  type: 'test'
  ...
# Subtest: failed or incomplete builds never publish a success stamp
ok 7 - failed or incomplete builds never publish a success stamp
  ---
  duration_ms: 8.2915
  type: 'test'
  ...
# Subtest: input changes during compilation and concurrent cache writes fail closed
ok 8 - input changes during compilation and concurrent cache writes fail closed
  ---
  duration_ms: 9.711
  type: 'test'
  ...
# Subtest: damaged cached products rebuild and the cache retains only the latest successful output
ok 9 - damaged cached products rebuild and the cache retains only the latest successful output
  ---
  duration_ms: 8.199667
  type: 'test'
  ...
# Subtest: both release paths use the same frontend cache without changing release gates
ok 10 - both release paths use the same frontend cache without changing release gates
  ---
  duration_ms: 1.960833
  type: 'test'
  ...
# Subtest: release CLI restores across release directories and skips npm installation on a cache hit
ok 11 - release CLI restores across release directories and skips npm installation on a cache hit
  ---
  duration_ms: 659.115458
  type: 'test'
  ...
# Subtest: coverage binds the real Git diff, components and tested tree
ok 12 - coverage binds the real Git diff, components and tested tree
  ---
  duration_ms: 1555.379334
  type: 'test'
  ...
# CI_EVIDENCE {"name":"receipt-consumer-before-recovery-other-machine","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"positiveVerifyPassed":true,"renamedShortcutPassed":true,"invalidVerifyExit":2}
# CI_EVIDENCE {"name":"receipt-consumer-recovered-other-machine","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]}],"verifyRejected":true,"defaultShortcutRejected":true,"restoredVerifyPassed":true,"cacheDecision":"external-input","result":"executed"}
# CI_EVIDENCE {"name":"receipt-consumer-before-recovery-missing-identity","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"positiveVerifyPassed":true,"renamedShortcutPassed":true,"invalidVerifyExit":2}
# CI_EVIDENCE {"name":"verify-only-identity-revocation","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"state":"revoked","environmentUnavailable":true,"scope":"partial","components":["config"]}
# CI_EVIDENCE {"name":"receipt-consumer-recovered-missing-identity","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]}],"verifyRejected":true,"defaultShortcutRejected":true,"restoredVerifyPassed":true,"cacheDecision":"external-input","result":"executed"}
# CI_EVIDENCE {"name":"receipt-consumer-before-recovery-legacy-receipt","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"positiveVerifyPassed":true,"renamedShortcutPassed":true,"invalidVerifyExit":2}
# CI_EVIDENCE {"name":"receipt-consumer-recovered-legacy-receipt","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]}],"verifyRejected":true,"defaultShortcutRejected":true,"restoredVerifyPassed":true,"cacheDecision":"external-input","result":"executed"}
# CI_EVIDENCE {"name":"focused-union","events":[{"phase":"install","components":["frontend-photo-study","frontend-question-card","frontend-wrong-coach","frontend-wrongbook"]},{"phase":"unit","components":["frontend-photo-study","frontend-question-card","frontend-wrong-coach","frontend-wrongbook"]},{"phase":"build","components":["frontend-photo-study","frontend-question-card","frontend-wrong-coach","frontend-wrongbook"]},{"phase":"browser","components":["frontend-photo-study","frontend-question-card","frontend-wrong-coach","frontend-wrongbook"]}],"requiredComponents":["frontend-photo-study","frontend-question-card","frontend-wrong-coach","frontend-wrongbook"],"cacheExecutions":[{"phase":"frontend-student-learning","result":"executed"},{"phase":"student-learning-browser","result":"executed"}],"proof":{"state":"success","components":["frontend-photo-study","frontend-question-card","frontend-wrong-coach","frontend-wrongbook"]}}
# CI_EVIDENCE {"name":"commit-reuse-and-diagnostic-revocation","events":[{"phase":"install","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"build","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]}],"requiredComponents":["frontend-wrongbook"],"cacheExecutions":[{"phase":"frontend-student-learning","result":"reused"},{"phase":"student-learning-browser","result":"reused"}],"diagnosticExit":1,"retryExit":1,"proof":{"state":"revoked","components":["frontend-wrongbook"]}}
# CI_EVIDENCE {"name":"configuration-diagnostic-commit-reuse","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]},{"phase":"config-pg","components":["config"]},{"phase":"config","components":["config"]},{"phase":"config-pg","components":["config"]}],"result":"reused","cacheDecision":"hit","diagnosticExecuted":1,"executionsAfterCommit":1,"executionsAfterFailureRecovery":6,"sourceLog":"/private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/xiangyang-ci-focused-xNY5kJ/.runtime/local-ci/20261028-235339-84342/configuration.log","originalElapsedMs":541,"elapsedMs":355,"cleanProofVerified":true,"omittedCoverageRejected":true,"postgresAlwaysExecuted":true,"postgresFailureRevokedProof":true,"archiveTreesRechecked":2,"archiveFailureCacheDecision":"hit","archiveFailureRevokedProof":true,"archiveFailureRecoveryVerified":true}
# CI_EVIDENCE {"name":"configuration-default-git-isolation","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]}],"result":"reused","cacheDecision":"hit","freshTemporaryCommitPassed":true,"defaultAttributesIgnored":true,"unisolatedAttributesFailed":true,"diagnosticProofAbsent":false}
# CI_EVIDENCE {"name":"configuration-default-npm-isolation","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]}],"result":"reused","cacheDecision":"hit","freshNpmTestPassed":true}
# CI_EVIDENCE {"name":"npm-external-initial-NPM_CONFIG_NODE_OPTIONS","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"cacheWriteReason":"external-input"}
# CI_EVIDENCE {"name":"npm-external-rejected-NPM_CONFIG_NODE_OPTIONS","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"actualNpmLifecycleFailed":true,"cacheDecision":"external-input","commitProofAbsent":true}
# CI_EVIDENCE {"name":"npm-external-initial-npm_config_node_options","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"cacheWriteReason":"external-input"}
# CI_EVIDENCE {"name":"npm-external-rejected-npm_config_node_options","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"actualNpmLifecycleFailed":true,"cacheDecision":"external-input","commitProofAbsent":true}
# CI_EVIDENCE {"name":"npm-external-initial-NPM_CONFIG_SCRIPT_SHELL","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"cacheWriteReason":"external-input"}
# CI_EVIDENCE {"name":"npm-external-rejected-NPM_CONFIG_SCRIPT_SHELL","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"actualNpmLifecycleFailed":true,"cacheDecision":"external-input","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-default-python-isolation","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"config","components":["config"]}],"userSiteEnabled":true,"unisolatedControlFailed":true,"result":"reused","cacheDecision":"hit","freshPythonStartupPassed":true}
# CI_EVIDENCE {"name":"configuration-digest-tool-shasum","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-digest-tool-perl","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-digest-tool-absolute-interpreter","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"executable-path-shadow-initial","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"actualToolInvoked":true,"cacheWriteReason":"stored"}
# CI_EVIDENCE {"name":"executable-path-shadow-rejected","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-cp","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-chmod","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-awk","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-mv","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-rm","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-install","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-cksum","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-node","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-rmdir","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-copy-tool-rg","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"realToolInvocation":true,"unchangedPath":true,"result":"failed","cacheDecision":"inputs-changed","commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-external-perl","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"actualShasumFailure":true,"cacheDisabled":true,"commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-external-ts-node","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"actualRegisterFailure":true,"cacheDisabled":true,"commitProofAbsent":true}
# CI_EVIDENCE {"name":"configuration-external-startup","events":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"exitCode":1,"commitProofAbsent":true,"cacheDisabled":true}
# Subtest: successful receipt consumers reject other-machine
ok 13 - successful receipt consumers reject other-machine
  ---
  duration_ms: 8734.664208
  type: 'test'
  ...
# Subtest: successful receipt consumers reject missing-identity
ok 14 - successful receipt consumers reject missing-identity
  ---
  duration_ms: 6232.169666
  type: 'test'
  ...
# Subtest: successful receipt consumers reject legacy-receipt
ok 15 - successful receipt consumers reject legacy-receipt
  ---
  duration_ms: 4902.410459
  type: 'test'
  ...
# Subtest: focused groups use one union run and manual selection cannot omit a required group
ok 16 - focused groups use one union run and manual selection cannot omit a required group
  ---
  duration_ms: 3280.62325
  type: 'test'
  ...
# Subtest: unchanged dirty-to-committed stages reuse evidence while diagnostics force execution
ok 17 - unchanged dirty-to-committed stages reuse evidence while diagnostics force execution
  ---
  duration_ms: 6463.674792
  type: 'test'
  ...
# Subtest: a browser failure blocks the default gate and a later dirty pass still cannot certify
ok 18 - a browser failure blocks the default gate and a later dirty pass still cannot certify
  ---
  duration_ms: 3348.597375
  type: 'test'
  ...
# Subtest: configuration diagnostic evidence survives commit but never bypasses clean proof, coverage or failed recovery
ok 19 - configuration diagnostic evidence survives commit but never bypasses clean proof, coverage or failed recovery
  ---
  duration_ms: 12541.593666
  type: 'test'
  ...
# Subtest: configuration isolates mutable default Git configuration while preserving reuse and fresh commits
ok 20 - configuration isolates mutable default Git configuration while preserving reuse and fresh commits
  ---
  duration_ms: 3833.274917
  type: 'test'
  ...
# Subtest: configuration isolates default npm configuration from actual npm test execution
ok 21 - configuration isolates default npm configuration from actual npm test execution
  ---
  duration_ms: 3894.05225
  type: 'test'
  ...
# Subtest: external NPM_CONFIG_NODE_OPTIONS cannot hide changed npm lifecycle input
ok 22 - external NPM_CONFIG_NODE_OPTIONS cannot hide changed npm lifecycle input
  ---
  duration_ms: 1819.574167
  type: 'test'
  ...
# Subtest: external npm_config_node_options cannot hide changed npm lifecycle input
ok 23 - external npm_config_node_options cannot hide changed npm lifecycle input
  ---
  duration_ms: 1894.41925
  type: 'test'
  ...
# Subtest: external NPM_CONFIG_SCRIPT_SHELL cannot hide changed npm lifecycle input
ok 24 - external NPM_CONFIG_SCRIPT_SHELL cannot hide changed npm lifecycle input
  ---
  duration_ms: 2011.2115
  type: 'test'
  ...
# Subtest: configuration isolates default Python user startup while preserving reuse and actual execution
ok 25 - configuration isolates default Python user startup while preserving reuse and actual execution
  ---
  duration_ms: 4153.073709
  type: 'test'
  ...
# Subtest: configuration invalidates changed shasum bytes before signing
ok 26 - configuration invalidates changed shasum bytes before signing
  ---
  duration_ms: 3108.077333
  type: 'test'
  ...
# Subtest: configuration invalidates changed perl bytes before signing
ok 27 - configuration invalidates changed perl bytes before signing
  ---
  duration_ms: 2751.852792
  type: 'test'
  ...
# Subtest: configuration invalidates changed absolute-interpreter bytes before signing
ok 28 - configuration invalidates changed absolute-interpreter bytes before signing
  ---
  duration_ms: 3072.434875
  type: 'test'
  ...
# Subtest: configuration binds the executable PATH tool behind a non-executable shadow
ok 29 - configuration binds the executable PATH tool behind a non-executable shadow
  ---
  duration_ms: 3263.697209
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot cp before signing
ok 30 - configuration invalidates changed snapshot cp before signing
  ---
  duration_ms: 3660.309792
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot chmod before signing
ok 31 - configuration invalidates changed snapshot chmod before signing
  ---
  duration_ms: 3567.197041
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot awk before signing
ok 32 - configuration invalidates changed snapshot awk before signing
  ---
  duration_ms: 2916.168625
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot mv before signing
ok 33 - configuration invalidates changed snapshot mv before signing
  ---
  duration_ms: 3211.462291
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot rm before signing
ok 34 - configuration invalidates changed snapshot rm before signing
  ---
  duration_ms: 3803.296292
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot install before signing
ok 35 - configuration invalidates changed snapshot install before signing
  ---
  duration_ms: 3075.85475
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot cksum before signing
ok 36 - configuration invalidates changed snapshot cksum before signing
  ---
  duration_ms: 2879.472042
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot node before signing
ok 37 - configuration invalidates changed snapshot node before signing
  ---
  duration_ms: 2814.971042
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot rmdir before signing
ok 38 - configuration invalidates changed snapshot rmdir before signing
  ---
  duration_ms: 3017.323916
  type: 'test'
  ...
# Subtest: configuration invalidates changed snapshot rg before signing
ok 39 - configuration invalidates changed snapshot rg before signing
  ---
  duration_ms: 2924.587583
  type: 'test'
  ...
# Subtest: external Perl startup modules cannot hide a changed shasum failure
ok 40 - external Perl startup modules cannot hide a changed shasum failure
  ---
  duration_ms: 1674.630416
  type: 'test'
  ...
# Subtest: an external TS_NODE_PROJECT changed at the same path cannot hide an actual ts-node failure
ok 41 - an external TS_NODE_PROJECT changed at the same path cannot hide an actual ts-node failure
  ---
  duration_ms: 1890.445125
  type: 'test'
  ...
# Subtest: an external BASH_ENV changed at the same path cannot hide a configuration failure
ok 42 - an external BASH_ENV changed at the same path cannot hide a configuration failure
  ---
  duration_ms: 1706.471166
  type: 'test'
  ...
# Subtest: shared revocation invalidates another worktree stamp and cached stages at the same SHA
ok 43 - shared revocation invalidates another worktree stamp and cached stages at the same SHA
  ---
  duration_ms: 7590.687
  type: 'test'
  ...
# Subtest: a clean diagnostic prerequisite failure revokes old success before stage execution
ok 44 - a clean diagnostic prerequisite failure revokes old success before stage execution
  ---
  duration_ms: 3829.566958
  type: 'test'
  ...
# CI_EVIDENCE {"name":"concurrent-failure-dominates-older-completion","events":[{"phase":"install","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"build","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]},{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]}],"peerEvents":[{"phase":"install","components":[]},{"phase":"config","components":["config"]}],"ordering":"queued","configurationExit":1,"businessGateExit":0,"revokedState":"revoked","requiredComponents":["config","frontend-wrongbook"],"cacheExecutions":{"inFlight":[{"phase":"frontend-student-learning","result":"executed"},{"phase":"student-learning-browser","result":"executed"}],"recovered":[{"phase":"frontend-student-learning","result":"executed"},{"phase":"student-learning-browser","result":"executed"}]},"proof":{"state":"success","components":["config","frontend-wrongbook"]}}
# Subtest: a later configuration failure cannot be overwritten by an in-flight business gate
ok 45 - a later configuration failure cannot be overwritten by an in-flight business gate
  ---
  duration_ms: 6061.923208
  type: 'test'
  ...
# CI_EVIDENCE {"name":"identity-failure-concurrency-verify","events":[{"phase":"install","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"build","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]}],"ordering":"queued","identityExit":2,"configurationExit":1,"state":"revoked","components":["config","frontend-wrongbook"]}
# CI_EVIDENCE {"name":"identity-failure-concurrency-recovered-verify","events":[{"phase":"install","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"build","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]},{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]}],"executed":["install","config","unit","browser"],"state":"success","components":["config","frontend-wrongbook"]}
# Subtest: concurrent verify identity failure preserves the later configuration failure
ok 46 - concurrent verify identity failure preserves the later configuration failure
  ---
  duration_ms: 8803.373375
  type: 'test'
  ...
# CI_EVIDENCE {"name":"identity-failure-concurrency-default","events":[{"phase":"install","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"build","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]}],"ordering":"queued","identityExit":2,"configurationExit":1,"state":"revoked","components":["config","frontend-wrongbook"]}
# CI_EVIDENCE {"name":"identity-failure-concurrency-recovered-default","events":[{"phase":"install","components":["frontend-wrongbook"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"build","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]},{"phase":"install","components":[]},{"phase":"config","components":["config"]},{"phase":"unit","components":["frontend-wrongbook"]},{"phase":"browser","components":["frontend-wrongbook"]}],"executed":["install","config","unit","browser"],"state":"success","components":["config","frontend-wrongbook"]}
# Subtest: concurrent default identity failure preserves the later configuration failure
ok 47 - concurrent default identity failure preserves the later configuration failure
  ---
  duration_ms: 10134.450917
  type: 'test'
  ...
# CI_EVIDENCE {"name":"configuration-python-hook-git-isolation","actualPythonHook":true,"changedDefaultGitConfig":true,"decision":"deny"}
# CI_EVIDENCE {"name":"configuration-hook-caller-ignore","actualGitCheckIgnore":true,"decision":"pass"}
# Subtest: Codex hook blocks full CI before execution across worktrees
ok 48 - Codex hook blocks full CI before execution across worktrees
  ---
  duration_ms: 2109.070416
  type: 'test'
  ...
# Subtest: dependency cache reuses unchanged installs and invalidates changed or missing locks
ok 49 - dependency cache reuses unchanged installs and invalidates changed or missing locks
  ---
  duration_ms: 680.994083
  type: 'test'
  ...
# Subtest: textbook changes select a nonempty textbook suite while shared services retain backend coverage
ok 50 - textbook changes select a nonempty textbook suite while shared services retain backend coverage
  ---
  duration_ms: 195.673417
  type: 'test'
  ...
# Subtest: photo and wrongbook changes select their business chain, not whole components
ok 51 - photo and wrongbook changes select their business chain, not whole components
  ---
  duration_ms: 0.619
  type: 'test'
  ...
# Subtest: photo and wrongbook UI changes always retain the voice browser regression gate
ok 52 - photo and wrongbook UI changes always retain the voice browser regression gate
  ---
  duration_ms: 13.689583
  type: 'test'
  ...
# Subtest: focused frontend gates retain all shared unit tests and the actual consuming browser paths
ok 53 - focused frontend gates retain all shared unit tests and the actual consuming browser paths
  ---
  duration_ms: 7.512875
  type: 'test'
  ...
# Subtest: only reviewed source and test ownership narrows a frontend gate
ok 54 - only reviewed source and test ownership narrows a frontend gate
  ---
  duration_ms: 0.390708
  type: 'test'
  ...
# Subtest: focused certificates cover only their own scope and module unions remove duplicates without losing children
ok 55 - focused certificates cover only their own scope and module unions remove duplicates without losing children
  ---
  duration_ms: 0.125
  type: 'test'
  ...
# Subtest: new browser cases are included conservatively and missing browser coverage fails closed
ok 56 - new browser cases are included conservatively and missing browser coverage fails closed
  ---
  duration_ms: 16.134125
  type: 'test'
  ...
# Subtest: focused registry points to existing reviewed sources and tests
ok 57 - focused registry points to existing reviewed sources and tests
  ---
  duration_ms: 0.301917
  type: 'test'
  ...
# Subtest: module includes database, shared contracts and browser cases but excludes unrelated suites
ok 58 - module includes database, shared contracts and browser cases but excludes unrelated suites
  ---
  duration_ms: 2.061167
  type: 'test'
  ...
# Subtest: supervisor selects module files, preserves builds and clears external selection
ok 59 - supervisor selects module files, preserves builds and clears external selection
  ---
  duration_ms: 0.864958
  type: 'test'
  ...
# Subtest: isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
ok 60 - isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
  ---
  duration_ms: 0.163125
  type: 'test'
  ...
# Subtest: module coverage cannot certify another module or the whole component
ok 61 - module coverage cannot certify another module or the whole component
  ---
  duration_ms: 162.182875
  type: 'test'
  ...
# Subtest: shared policy stops old worktrees from rerunning a whole component for module-only edits
ok 62 - shared policy stops old worktrees from rerunning a whole component for module-only edits
  ---
  duration_ms: 0.239459
  type: 'test'
  ...
# Subtest: real component runners execute only selected files and reject empty or failed selections
ok 63 - real component runners execute only selected files and reject empty or failed selections
  ---
  duration_ms: 481.436833
  type: 'test'
  ...
# Subtest: verified textbook CLI shares the closed textbook module scope
ok 64 - verified textbook CLI shares the closed textbook module scope
  ---
  duration_ms: 0.082042
  type: 'test'
  ...
# Subtest: only the registered textbook tab visual evidence is documentation
ok 65 - only the registered textbook tab visual evidence is documentation
  ---
  duration_ms: 4.996541
  type: 'test'
  ...
# Subtest: core learning runner and its regression tests belong to config CI
ok 66 - core learning runner and its regression tests belong to config CI
  ---
  duration_ms: 0.269083
  type: 'test'
  ...
# Subtest: Agent synthetic visual evidence is limited to the reviewed screenshot paths
ok 67 - Agent synthetic visual evidence is limited to the reviewed screenshot paths
  ---
  duration_ms: 0.140375
  type: 'test'
  ...
# Subtest: whole-page Agent visual evidence is restricted to registered synthetic viewports and themes
ok 68 - whole-page Agent visual evidence is restricted to registered synthetic viewports and themes
  ---
  duration_ms: 1.571208
  type: 'test'
  ...
# Subtest: quality tools stay in config while runtime and unknown changes retain their actual scope
ok 69 - quality tools stay in config while runtime and unknown changes retain their actual scope
  ---
  duration_ms: 0.212375
  type: 'test'
  ...
# Subtest: read-aloud exception allows only one version literal and retains every other byte
ok 70 - read-aloud exception allows only one version literal and retains every other byte
  ---
  duration_ms: 0.533125
  type: 'test'
  ...
# Subtest: planner verifies the complete working tree diff against the real baseline
ok 71 - planner verifies the complete working tree diff against the real baseline
  ---
  duration_ms: 481.92875
  type: 'test'
  ...
# Subtest: documentation and CI configuration avoid business regression
ok 72 - documentation and CI configuration avoid business regression
  ---
  duration_ms: 0.227042
  type: 'test'
  ...
# Subtest: \#1066 registers only exact synthetic review evidence without narrowing business gates
ok 73 - \#1066 registers only exact synthetic review evidence without narrowing business gates
  ---
  duration_ms: 0.251708
  type: 'test'
  ...
# Subtest: fixed English visual evidence is documentation without exempting unknown files or runtime edits
ok 74 - fixed English visual evidence is documentation without exempting unknown files or runtime edits
  ---
  duration_ms: 0.321417
  type: 'test'
  ...
# Subtest: \#1055 registers only inspected synthetic card evidence and preserves business scope
ok 75 - \#1055 registers only inspected synthetic card evidence and preserves business scope
  ---
  duration_ms: 0.110292
  type: 'test'
  ...
# Subtest: \#984 textbook review evidence allows only the committed redacted readback and screenshots
ok 76 - \#984 textbook review evidence allows only the committed redacted readback and screenshots
  ---
  duration_ms: 0.269708
  type: 'test'
  ...
# Subtest: \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
ok 77 - \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
  ---
  duration_ms: 0.559917
  type: 'test'
  ...
# Subtest: health compatibility and staging status tests use config checks without weakening deployment scope
ok 78 - health compatibility and staging status tests use config checks without weakening deployment scope
  ---
  duration_ms: 0.204958
  type: 'test'
  ...
# Subtest: report storage runtime config is critical; named database runners execute backend checks
ok 79 - report storage runtime config is critical; named database runners execute backend checks
  ---
  duration_ms: 0.2825
  type: 'test'
  ...
# Subtest: isolated component changes select the component gate
ok 80 - isolated component changes select the component gate
  ---
  duration_ms: 0.049042
  type: 'test'
  ...
# Subtest: the transcription contract already executed by gateway npm test belongs to gateway
ok 81 - the transcription contract already executed by gateway npm test belongs to gateway
  ---
  duration_ms: 0.028375
  type: 'test'
  ...
# Subtest: the browser server runner covers config and both consumers without accepting unknown neighbors
ok 82 - the browser server runner covers config and both consumers without accepting unknown neighbors
  ---
  duration_ms: 0.026458
  type: 'test'
  ...
# Subtest: photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
ok 83 - photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
  ---
  duration_ms: 0.052792
  type: 'test'
  ...
# Subtest: diagram prompt-only changes select the constrained prompt gate
ok 84 - diagram prompt-only changes select the constrained prompt gate
  ---
  duration_ms: 0.02675
  type: 'test'
  ...
# Subtest: vocabulary changes select the affected component gate
ok 85 - vocabulary changes select the affected component gate
  ---
  duration_ms: 0.48775
  type: 'test'
  ...
# Subtest: \#650 partial exception matches only reviewed contents and rejects widened scope
ok 86 - \#650 partial exception matches only reviewed contents and rejects widened scope
  ---
  duration_ms: 98.747916
  type: 'test'
  ...
# Subtest: textbook ingestion maps only textbook-owned changes to textbook plus config CI
ok 87 - textbook ingestion maps only textbook-owned changes to textbook plus config CI
  ---
  duration_ms: 0.280375
  type: 'test'
  ...
# Subtest: shared, schema and dependency changes select components; unknown paths block
ok 88 - shared, schema and dependency changes select components; unknown paths block
  ---
  duration_ms: 0.098042
  type: 'test'
  ...
# Subtest: frontend archive release and its regression test select config without exempting adjacent deployment files
ok 89 - frontend archive release and its regression test select config without exempting adjacent deployment files
  ---
  duration_ms: 0.0395
  type: 'test'
  ...
# Subtest: reviewed release probe scripts select configuration without widening unknown deployment files
ok 90 - reviewed release probe scripts select configuration without widening unknown deployment files
  ---
  duration_ms: 0.036542
  type: 'test'
  ...
# Subtest: fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
ok 91 - fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
  ---
  duration_ms: 0.031708
  type: 'test'
  ...
# Subtest: diagram exception checks literal contents, never trusts the service path
ok 92 - diagram exception checks literal contents, never trusts the service path
  ---
  duration_ms: 0.232708
  type: 'test'
  ...
# Subtest: reviewed chat lifecycle module uses frontend gate without exempting shared contracts
ok 93 - reviewed chat lifecycle module uses frontend gate without exempting shared contracts
  ---
  duration_ms: 0.057334
  type: 'test'
  ...
# Subtest: actual diagram sources narrow only named literals and preserve surrounding instructions
ok 94 - actual diagram sources narrow only named literals and preserve surrounding instructions
  ---
  duration_ms: 1.311583
  type: 'test'
  ...
# Subtest: planner validates prompt changes against Git, including untracked and deleted services
ok 95 - planner validates prompt changes against Git, including untracked and deleted services
  ---
  duration_ms: 426.941041
  type: 'test'
  ...
# Subtest: ordinary student, API, router and backend feature changes stay component-scoped
ok 96 - ordinary student, API, router and backend feature changes stay component-scoped
  ---
  duration_ms: 0.17775
  type: 'test'
  ...
# Subtest: security and nested public contracts retain affected component gates
ok 97 - security and nested public contracts retain affected component gates
  ---
  duration_ms: 0.049209
  type: 'test'
  ...
# Subtest: RBAC services, controllers and DTOs require backend and frontend CI
ok 98 - RBAC services, controllers and DTOs require backend and frontend CI
  ---
  duration_ms: 0.0415
  type: 'test'
  ...
# Subtest: \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
ok 99 - \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
  ---
  duration_ms: 1932.463125
  type: 'test'
  ...
# Subtest: Pi container and staging configuration require backend and config checks
ok 100 - Pi container and staging configuration require backend and config checks
  ---
  duration_ms: 0.111417
  type: 'test'
  ...
# Subtest: only versioned Unit 1 final media is registered as frontend impact
ok 101 - only versioned Unit 1 final media is registered as frontend impact
  ---
  duration_ms: 0.09175
  type: 'test'
  ...
# Subtest: photo reference integration narrows only exact additions in shared entrypoints
ok 102 - photo reference integration narrows only exact additions in shared entrypoints
  ---
  duration_ms: 0.115708
  type: 'test'
  ...
# Subtest: \#984 Grade 9 code evidence registers only the inspected artifact paths
ok 103 - \#984 Grade 9 code evidence registers only the inspected artifact paths
  ---
  duration_ms: 0.100209
  type: 'test'
  ...
# Subtest: composer spacing screenshots are fixed evidence and do not narrow runtime gates
ok 104 - composer spacing screenshots are fixed evidence and do not narrow runtime gates
  ---
  duration_ms: 0.045792
  type: 'test'
  ...
# Subtest: photo compact composer screenshots are fixed evidence and preserve runtime gates
ok 105 - photo compact composer screenshots are fixed evidence and preserve runtime gates
  ---
  duration_ms: 0.039959
  type: 'test'
  ...
# Subtest: grade-eight raw evidence has exact docs scope without admitting neighbouring files
ok 106 - grade-eight raw evidence has exact docs scope without admitting neighbouring files
  ---
  duration_ms: 0.063833
  type: 'test'
  ...
# Subtest: shared hook verifies the pushing worktree and reuses its partial proof
ok 107 - shared hook verifies the pushing worktree and reuses its partial proof
  ---
  duration_ms: 1561.004375
  type: 'test'
  ...
# Subtest: pre-push stops before unverified full CI and only starts an eligible partial plan
ok 108 - pre-push stops before unverified full CI and only starts an eligible partial plan
  ---
  duration_ms: 835.116209
  type: 'test'
  ...
# CI_EVIDENCE {"name":"selected-legacy-proof-rejected","positiveReceiptSelected":true,"legacyV2Rejected":true,"hostnameFormatRejected":true}
# CI_EVIDENCE {"name":"proof-stable-machine-identity","renamedBaselinePreserved":true,"otherMachineRejected":true}
# CI_EVIDENCE {"name":"proof-missing-machine-identity","recordRejected":true,"previousReceiptUnchanged":true}
# Subtest: a database migration without a verified baseline plans backend partial CI
ok 109 - a database migration without a verified baseline plans backend partial CI
  ---
  duration_ms: 1696.820583
  type: 'test'
  ...
# Subtest: reuse full local evidence across worktrees and equal trees without remote status
ok 110 - reuse full local evidence across worktrees and equal trees without remote status
  ---
  duration_ms: 7401.798708
  type: 'test'
  ...
# Subtest: task branch uses its local main ancestor without rechecking older migrations
ok 111 - task branch uses its local main ancestor without rechecking older migrations
  ---
  duration_ms: 1021.707375
  type: 'test'
  ...
# Subtest: both release targets round-trip dist only, with portable file permissions
ok 112 - both release targets round-trip dist only, with portable file permissions
  ---
  duration_ms: 15.021583
  type: 'test'
  ...
# Subtest: current-sized static media above 64 MiB can be packed and verified within bounded limits
ok 113 - current-sized static media above 64 MiB can be packed and verified within bounded limits
  ---
  duration_ms: 699.495875
  type: 'test'
  ...
# Subtest: version, target, build flags, signature, signer permissions and expiry fail closed
ok 114 - version, target, build flags, signature, signer permissions and expiry fail closed
  ---
  duration_ms: 8.933584
  type: 'test'
  ...
# Subtest: server requires a signed CI success for the same SHA/tree, and packing rejects the newest revoked status
ok 115 - server requires a signed CI success for the same SHA/tree, and packing rejects the newest revoked status
  ---
  duration_ms: 5.885792
  type: 'test'
  ...
# Subtest: signed traversal, hidden files, native modules, collisions and missing entry are rejected before writes
ok 116 - signed traversal, hidden files, native modules, collisions and missing entry are rejected before writes
  ---
  duration_ms: 12.718083
  type: 'test'
  ...
# Subtest: packing rejects symlinks and native modules; extraction rejects symlink destinations
ok 117 - packing rejects symlinks and native modules; extraction rejects symlink destinations
  ---
  duration_ms: 5.003666
  type: 'test'
  ...
# Subtest: stdin upload verifies checksum, rejects truncation, disconnect and size limits without publishing a file
ok 118 - stdin upload verifies checksum, rejects truncation, disconnect and size limits without publishing a file
  ---
  duration_ms: 6.839916
  type: 'test'
  ...
# Subtest: gzip expansion is bounded
ok 119 - gzip expansion is bounded
  ---
  duration_ms: 5.277458
  type: 'test'
  ...
# Subtest: fixed server entry advertises protocol and rejects malformed extra arguments before any server work
ok 120 - fixed server entry advertises protocol and rejects malformed extra arguments before any server work
  ---
  duration_ms: 16.67275
  type: 'test'
  ...
# Subtest: GitHub transport downloads exact attachment, streams it over SSH, and rejects old receivers or corrupt downloads
ok 121 - GitHub transport downloads exact attachment, streams it over SSH, and rejects old receivers or corrupt downloads
  ---
  duration_ms: 1834.119541
  type: 'test'
  ...
# Subtest: frontend deploy consumes signed output without npm, preserves old assets and rolls back failed HTTP acceptance
ok 122 - frontend deploy consumes signed output without npm, preserves old assets and rolls back failed HTTP acceptance
  ---
  duration_ms: 2848.012375
  type: 'test'
  ...
# Subtest: full release directory satisfies the unchanged OCR and Pi identity contracts
ok 123 - full release directory satisfies the unchanged OCR and Pi identity contracts
  ---
  duration_ms: 33.45125
  type: 'test'
  ...
# Subtest: repeating a full artifact release replaces only generated dist in the owned SHA archive
ok 124 - repeating a full artifact release replaces only generated dist in the owned SHA archive
  ---
  duration_ms: 284.475458
  type: 'test'
  ...
# Subtest: full release build section skips both compilers with an artifact but keeps Linux dependencies and Prisma
ok 125 - full release build section skips both compilers with an artifact but keeps Linux dependencies and Prisma
  ---
  duration_ms: 1690.280959
  type: 'test'
  ...
# Subtest: local entry prepares, deploys directly without GitHub writes, and supports an explicit GitHub relay
ok 126 - local entry prepares, deploys directly without GitHub writes, and supports an explicit GitHub relay
  ---
  duration_ms: 2963.8735
  type: 'test'
  ...
# Subtest: release protection audit validates tag coverage, bypasses, reviewers and deployment sources
ok 127 - release protection audit validates tag coverage, bypasses, reviewers and deployment sources
  ---
  duration_ms: 9366.599792
  type: 'test'
  ...
# Subtest: different work directories serialize and release the shared lock
ok 128 - different work directories serialize and release the shared lock
  ---
  duration_ms: 1023.634
  type: 'test'
  ...
# Subtest: cancellation reaps the worker before admitting the next run
ok 129 - cancellation reaps the worker before admitting the next run
  ---
  duration_ms: 165.051291
  type: 'test'
  ...
# Subtest: Ctrl+C reaps the worker and releases the lock
ok 130 - Ctrl+C reaps the worker and releases the lock
  ---
  duration_ms: 55.975542
  type: 'test'
  ...
# Subtest: cancellation reaps a descendant that ignores TERM before releasing the lock
ok 131 - cancellation reaps a descendant that ignores TERM before releasing the lock
  ---
  duration_ms: 2415.912958
  type: 'test'
  ...
# Subtest: failed workers release the lock for a later run
ok 132 - failed workers release the lock for a later run
  ---
  duration_ms: 128.870459
  type: 'test'
  ...
# Subtest: cancellation revokes a pending local-ci success credential
ok 133 - cancellation revokes a pending local-ci success credential
  ---
  duration_ms: 213.247584
  type: 'test'
  ...
# Subtest: a stale lock is retained instead of starting another heavy run
ok 134 - a stale lock is retained instead of starting another heavy run
  ---
  duration_ms: 93.508458
  type: 'test'
  ...
# Subtest: configuration checks use their own serial queue; mixed business checks still wait
ok 135 - configuration checks use their own serial queue; mixed business checks still wait
  ---
  duration_ms: 1017.314625
  type: 'test'
  ...
# Subtest: failed and cancelled builds preserve existing CI proof files
ok 136 - failed and cancelled builds preserve existing CI proof files
  ---
  duration_ms: 322.054042
  type: 'test'
  ...
# CI_EVIDENCE {"name":"independent-cli-cache-reuse","phases":[{"phase":"frontend-student-learning","result":"reused","cacheDecision":"hit","semanticChange":"environment-changed","actualExecutions":2},{"phase":"student-learning-browser","result":"reused","cacheDecision":"hit","semanticChange":"environment-changed","actualExecutions":2}]}
# Subtest: unchanged dirty-to-commit input reuses successful execution without issuing a commit proof
ok 137 - unchanged dirty-to-commit input reuses successful execution without issuing a commit proof
  ---
  duration_ms: 2477.542916
  type: 'test'
  ...
# Subtest: independent CLI calls reuse identical inputs despite changing tool call IDs and still bind semantic environment
ok 138 - independent CLI calls reuse identical inputs despite changing tool call IDs and still bind semantic environment
  ---
  duration_ms: 3299.950625
  type: 'test'
  ...
# Subtest: source, tests, untracked input, CI runner, dependency locks and selected union each invalidate reuse
ok 139 - source, tests, untracked input, CI runner, dependency locks and selected union each invalidate reuse
  ---
  duration_ms: 3031.343792
  type: 'test'
  ...
# CI_EVIDENCE {"name":"generated-evidence-boundary","phase":"frontend","outputChangesReused":["added","modified-after-commit","deleted"],"fixtureChangesExecuted":["added","modified","deleted"]}
# CI_EVIDENCE {"name":"generated-evidence-boundary","phase":"browser","outputChangesReused":["added","modified-after-commit","deleted"],"fixtureChangesExecuted":["added","modified","deleted"]}
# Subtest: generated acceptance reports and screenshots do not invalidate unit or browser results, but fixtures still do
ok 140 - generated acceptance reports and screenshots do not invalidate unit or browser results, but fixtures still do
  ---
  duration_ms: 7728.82875
  type: 'test'
  ...
# Subtest: force execution exposes failures, removes old success and rejects damaged or incomplete logs
ok 141 - force execution exposes failures, removes old success and rejects damaged or incomplete logs
  ---
  duration_ms: 1353.6155
  type: 'test'
  ...
# CI_EVIDENCE {"name":"hostname-drift-during-stage","status":0,"hostnameReads":0,"output":"CACHE MISS frontend-student-learning (no-record)\\n\# tests 1\\n\# pass 1\\n\# fail 0\\n\# cancelled 0\\n\# skipped 0\\n\# todo 0\\n\\n"}
# CI_EVIDENCE {"name":"stable-machine-hostname-rename","result":"reused","cacheDecision":"hit","actualExecutions":1}
# CI_EVIDENCE {"name":"stable-machine-boundary","otherMachineExecuted":true,"unavailableIdentityUncached":true,"actualExecutions":3}
# Subtest: hostname drift during execution does not masquerade as changed source input
ok 142 - hostname drift during execution does not masquerade as changed source input
  ---
  duration_ms: 836.478416
  type: 'test'
  ...
# Subtest: independent CLI calls bind stable machine identity instead of network hostname
ok 143 - independent CLI calls bind stable machine identity instead of network hostname
  ---
  duration_ms: 890.841542
  type: 'test'
  ...
# Subtest: configuration reuse binds repository-wide inputs, backend locks, tools and backend environment
ok 144 - configuration reuse binds repository-wide inputs, backend locks, tools and backend environment
  ---
  duration_ms: 6482.890125
  type: 'test'
  ...
# Subtest: configuration source selection preserves caller global ignores without reading ignored private links
ok 145 - configuration source selection preserves caller global ignores without reading ignored private links
  ---
  duration_ms: 1496.098917
  type: 'test'
  ...
# CI_EVIDENCE {"name":"unstable-input-cache-reason","result":"failed","cacheWriteReason":"inputs-unstable","cached":false}
# Subtest: input changes during execution, even restored bytes, fail the stage and never create reusable success
ok 146 - input changes during execution, even restored bytes, fail the stage and never create reusable success
  ---
  duration_ms: 543.414791
  type: 'test'
  ...
# Subtest: browser reuse binds the built bundle and Chrome version; external state and local env files bypass it
ok 147 - browser reuse binds the built bundle and Chrome version; external state and local env files bypass it
  ---
  duration_ms: 1174.188917
  type: 'test'
  ...
# Subtest: cancelling the wrapper returns failure and cannot preserve an earlier success record
ok 148 - cancelling the wrapper returns failure and cannot preserve an earlier success record
  ---
  duration_ms: 787.248125
  type: 'test'
  ...
# Subtest: external manifests, upload files and mutable tool state always execute even when the same path is reused
ok 149 - external manifests, upload files and mutable tool state always execute even when the same path is reused
  ---
  duration_ms: 1609.432833
  type: 'test'
  ...
# Subtest: browser service URLs and acceptance modes cannot reuse deterministic frontend results
ok 150 - browser service URLs and acceptance modes cannot reuse deterministic frontend results
  ---
  duration_ms: 1764.632959
  type: 'test'
  ...
# CI_EVIDENCE {"name":"environment-change-diagnostics","result":"executed","cacheDecision":"environment-changed","environmentChanges":{"available":true,"added":["SYNTHETIC_ADDED"],"removed":["SYNTHETIC_REMOVED"],"changed":["SYNTHETIC_CHANGED"]},"environmentSourceLog":"/private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/ci-stage-cache-oJGBjp/.runtime/local-ci/env-before/frontend-student-learning.log","environmentCompletedAt":"2026-10-28T15:53:42.026Z","previousSourceMatched":true,"previousTimeMatched":true,"keyMode":"600","rawValuesAbsent":true,"callerEnvironmentPreserved":true}
# Subtest: environment diagnostics name added, removed and changed variables without storing their values
ok 151 - environment diagnostics name added, removed and changed variables without storing their values
  ---
  duration_ms: 833.519
  type: 'test'
  ...
# CI_EVIDENCE {"name":"legacy-environment-diagnostics","result":"executed","cacheDecision":"environment-changed","environmentChanges":{"available":false,"reason":"missing-history"}}
# Subtest: old records without per-variable history remain conservative and explicitly report unavailable diagnostics
ok 152 - old records without per-variable history remain conservative and explicitly report unavailable diagnostics
  ---
  duration_ms: 652.551375
  type: 'test'
  ...
# Subtest: signing preflight validates existing configuration without emitting a proof or key
ok 153 - signing preflight validates existing configuration without emitting a proof or key
  ---
  duration_ms: 272.776667
  type: 'test'
  ...
# Subtest: trusted proof is bound to repository, SHA, tree, scope, runner and expiry
ok 154 - trusted proof is bound to repository, SHA, tree, scope, runner and expiry
  ---
  duration_ms: 2.853125
  type: 'test'
  ...
# Subtest: deployment rejects a self-reported local-ci success without trusted proof
ok 155 - deployment rejects a self-reported local-ci success without trusted proof
  ---
  duration_ms: 1378.161875
  type: 'test'
  ...
# Subtest: read-aloud proof requires explicit signer scope permission and retains signature binding
ok 156 - read-aloud proof requires explicit signer scope permission and retains signature binding
  ---
  duration_ms: 0.974708
  type: 'test'
  ...
# Subtest: PR creation publishes and verifies CI before creating the PR
ok 157 - PR creation publishes and verifies CI before creating the PR
  ---
  duration_ms: 2738.3285
  type: 'test'
  ...
# Subtest: main, head or CI proof changes during review stop creation before push or publication
ok 158 - main, head or CI proof changes during review stop creation before push or publication
  ---
  duration_ms: 3188.315375
  type: 'test'
  ...
# Subtest: failed CI, push, signing or verification cannot create or merge a PR
ok 159 - failed CI, push, signing or verification cannot create or merge a PR
  ---
  duration_ms: 7520.027625
  type: 'test'
  ...
# Subtest: merge checks the PR identity, current main and pins the tested head
ok 160 - merge checks the PR identity, current main and pins the tested head
  ---
  duration_ms: 4410.996834
  type: 'test'
  ...
# Subtest: explicit local snapshot is privately copied and inspected after SHA256 verification
ok 161 - explicit local snapshot is privately copied and inspected after SHA256 verification
  ---
  duration_ms: 19.060791
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: relative path
ok 162 - invalid local snapshot fails before archive or database consumption: relative path
  ---
  duration_ms: 3.113375
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: missing hash
ok 163 - invalid local snapshot fails before archive or database consumption: missing hash
  ---
  duration_ms: 2.860458
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: malformed hash
ok 164 - invalid local snapshot fails before archive or database consumption: malformed hash
  ---
  duration_ms: 2.806041
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: hash mismatch
ok 165 - invalid local snapshot fails before archive or database consumption: hash mismatch
  ---
  duration_ms: 18.0955
  type: 'test'
  ...
# Subtest: matching hash cannot admit an invalid PostgreSQL archive
ok 166 - matching hash cannot admit an invalid PostgreSQL archive
  ---
  duration_ms: 18.7365
  type: 'test'
  ...
# Subtest: staging overrides inherited photo layout endpoints with its isolated OCR port
ok 167 - staging overrides inherited photo layout endpoints with its isolated OCR port
  ---
  duration_ms: 9.5485
  type: 'test'
  ...
# Subtest: staging status succeeds only when the isolated database and all HTTP endpoints are ready
ok 168 - staging status succeeds only when the isolated database and all HTTP endpoints are ready
  ---
  duration_ms: 13.65975
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when backend is unavailable
ok 169 - staging status reports every service and fails when backend is unavailable
  ---
  duration_ms: 13.288209
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when frontend is unavailable
ok 170 - staging status reports every service and fails when frontend is unavailable
  ---
  duration_ms: 12.475042
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when ocr is unavailable
ok 171 - staging status reports every service and fails when ocr is unavailable
  ---
  duration_ms: 11.712042
  type: 'test'
  ...
# Subtest: staging status checks the named database and still reports HTTP status when its query fails
ok 172 - staging status checks the named database and still reports HTTP status when its query fails
  ---
  duration_ms: 10.779333
  type: 'test'
  ...
# Subtest: staging status fails after reporting every component when the whole environment is stopped
ok 173 - staging status fails after reporting every component when the whole environment is stopped
  ---
  duration_ms: 10.646625
  type: 'test'
  ...
# Subtest: staging status preserves provenance failure and still reports every component
ok 174 - staging status preserves provenance failure and still reports every component
  ---
  duration_ms: 12.880833
  type: 'test'
  ...
# Subtest: staging status preserves lease failure and still reports every component
ok 175 - staging status preserves lease failure and still reports every component
  ---
  duration_ms: 12.198
  type: 'test'
  ...
# Subtest: staging status retains isolated instance port overrides
ok 176 - staging status retains isolated instance port overrides
  ---
  duration_ms: 12.4385
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway ready state without deployment
ok 177 - staging status aggregates managed gateway ready state without deployment
  ---
  duration_ms: 12.583
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway unavailable state without deployment
ok 178 - staging status aggregates managed gateway unavailable state without deployment
  ---
  duration_ms: 12.3195
  type: 'test'
  ...
# Subtest: Pi-only status preserves its existing uninitialized semantics without running normal staging checks
ok 179 - Pi-only status preserves its existing uninitialized semantics without running normal staging checks
  ---
  duration_ms: 12.622834
  type: 'test'
  ...
# Subtest: health-check preserves Pi-only dispatch and delegated failures
ok 180 - health-check preserves Pi-only dispatch and delegated failures
  ---
  duration_ms: 13.063708
  type: 'test'
  ...
# Subtest: health-check compatibility entry runs the same read-only isolated status checks
ok 181 - health-check compatibility entry runs the same read-only isolated status checks
  ---
  duration_ms: 15.157583
  type: 'test'
  ...
# Subtest: health-check forwards only status and preserves the staging hook exit code
ok 182 - health-check forwards only status and preserves the staging hook exit code
  ---
  duration_ms: 6.616916
  type: 'test'
  ...
# Subtest: health compatibility entries delegate checks instead of retaining independent environment or API logic
ok 183 - health compatibility entries delegate checks instead of retaining independent environment or API logic
  ---
  duration_ms: 0.552625
  type: 'test'
  ...
# Subtest: Windows health compatibility quotes its project path and preserves the delegated exit code before popd
ok 184 - Windows health compatibility quotes its project path and preserves the delegated exit code before popd
  ---
  duration_ms: 0.174416
  type: 'test'
  ...
# Subtest: staging builds before stopping the running service and fails early for empty dependency directories
ok 185 - staging builds before stopping the running service and fails early for empty dependency directories
  ---
  duration_ms: 11149.854667
  type: 'test'
  ...
1..185
# tests 185
# suites 0
# pass 185
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 148935.035875
TAP version 13
# Subtest: Unrun/unreviewed cases stay in denominator and prevent pass
ok 1 - Unrun/unreviewed cases stay in denominator and prevent pass
  ---
  duration_ms: 1.3375
  type: 'test'
  ...
# Subtest: Changed evidence or invented citations cannot receive a score
ok 2 - Changed evidence or invented citations cannot receive a score
  ---
  duration_ms: 0.326666
  type: 'test'
  ...
# Subtest: An incorrect answer fails despite otherwise perfect scores
ok 3 - An incorrect answer fails despite otherwise perfect scores
  ---
  duration_ms: 0.22675
  type: 'test'
  ...
# Subtest: Reviewed accuracy and planned denominator are distinct
ok 4 - Reviewed accuracy and planned denominator are distinct
  ---
  duration_ms: 0.320334
  type: 'test'
  ...
# Subtest: Duplicate result cannot inflate accuracy
ok 5 - Duplicate result cannot inflate accuracy
  ---
  duration_ms: 0.1065
  type: 'test'
  ...
# Subtest: Teaching failure cannot be reported as an overall pass
ok 6 - Teaching failure cannot be reported as an overall pass
  ---
  duration_ms: 0.2125
  type: 'test'
  ...
# Subtest: Coach challenge is independently scored with a coach-only denominator
ok 7 - Coach challenge is independently scored with a coach-only denominator
  ---
  duration_ms: 0.672084
  type: 'test'
  ...
# Subtest: Coach challenge review must cite that reply, and missing review stays pending
ok 8 - Coach challenge review must cite that reply, and missing review stays pending
  ---
  duration_ms: 0.267875
  type: 'test'
  ...
# Subtest: live local E2E rejects a stale, dirty, or unlabeled staging build
ok 9 - live local E2E rejects a stale, dirty, or unlabeled staging build
  ---
  duration_ms: 0.57225
  type: 'test'
  ...
# Subtest: local staging ports only accept the declared numeric overrides
ok 10 - local staging ports only accept the declared numeric overrides
  ---
  duration_ms: 3.267667
  type: 'test'
  ...
# Subtest: local target and account API endpoint use one paired managed staging configuration
ok 11 - local target and account API endpoint use one paired managed staging configuration
  ---
  duration_ms: 27.503542
  type: 'test'
  ...
# Subtest: only a managed local staging path and matching isolated database are accepted
ok 12 - only a managed local staging path and matching isolated database are accepted
  ---
  duration_ms: 0.477667
  type: 'test'
  ...
# Subtest: production rejects non-official and insecure targets before any browser call
ok 13 - production rejects non-official and insecure targets before any browser call
  ---
  duration_ms: 2.199625
  type: 'test'
  ...
# Subtest: local tests stay on isolated staging frontend and smoke plan is bounded
ok 14 - local tests stay on isolated staging frontend and smoke plan is bounded
  ---
  duration_ms: 1.329583
  type: 'test'
  ...
# Subtest: production health accepts the public API envelope and rejects a disconnected database
ok 15 - production health accepts the public API envelope and rejects a disconnected database
  ---
  duration_ms: 0.188917
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 15
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 93.934167
TAP version 13
# Subtest: browser refuses an occupied foreign server before running tests
ok 1 - browser refuses an occupied foreign server before running tests
  ---
  duration_ms: 2061.486
  type: 'test'
  ...
# Subtest: browser-postgres refuses an occupied foreign server before running tests
ok 2 - browser-postgres refuses an occupied foreign server before running tests
  ---
  duration_ms: 2034.1795
  type: 'test'
  ...
# Subtest: preview defaults to an independent port and passes its own ready URL to tests
ok 3 - preview defaults to an independent port and passes its own ready URL to tests
  ---
  duration_ms: 1052.021
  type: 'test'
  ...
# Subtest: browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines
ok 4 - browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines
  ---
  duration_ms: 1.264084
  type: 'test'
  ...
# Subtest: whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
ok 5 - whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
  ---
  duration_ms: 792.86
  type: 'test'
  ...
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 6 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 0.527917
  type: 'test'
  ...
# Subtest: prepared PostgreSQL browser mode creates isolated schemas without rerunning component suites
ok 7 - prepared PostgreSQL browser mode creates isolated schemas without rerunning component suites
  ---
  duration_ms: 2189.470416
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 8 - a child that exits without TAP cannot report success
  ---
  duration_ms: 37.884333
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 9 - strict core gate: passing behavior
  ---
  duration_ms: 59.186708
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 10 - strict core gate: broken behavior
  ---
  duration_ms: 59.185791
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 11 - strict core gate: skipped environment
  ---
  duration_ms: 65.72775
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 12 - strict core gate: empty suite
  ---
  duration_ms: 54.798875
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 13 - strict core gate: syntax error
  ---
  duration_ms: 56.751417
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 14 - strict core gate: exit without TAP
  ---
  duration_ms: 60.41175
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 15 - strict core gate: todo
  ---
  duration_ms: 62.056083
  type: 'test'
  ...
# Subtest: controlled browser files overlap with a maximum of two isolated workers and still block failure
ok 16 - controlled browser files overlap with a maximum of two isolated workers and still block failure
  ---
  duration_ms: 562.243333
  type: 'test'
  ...
# Subtest: database browser files remain serialized
ok 17 - database browser files remain serialized
  ---
  duration_ms: 1726.41725
  type: 'test'
  ...
# Subtest: parent and whole frontend discover browser cases while standalone environments stay excluded
ok 18 - parent and whole frontend discover browser cases while standalone environments stay excluded
  ---
  duration_ms: 346.345791
  type: 'test'
  ...
# Subtest: focused browser groups run their union with protected and newly discovered cases
ok 19 - focused browser groups run their union with protected and newly discovered cases
  ---
  duration_ms: 668.897125
  type: 'test'
  ...
# hint: Using 'master' as the name for the initial branch. This default branch name
# hint: is subject to change. To configure the initial branch name to use in all
# hint: of your new repositories, which will suppress this warning, call:
# hint:
# hint: \\tgit config --global init.defaultBranch <name>
# hint:
# hint: Names commonly chosen instead of 'master' are 'main', 'trunk' and
# hint: 'development'. The just-created branch can be renamed via this command:
# hint:
# hint: \\tgit branch -m <name>
# hint:
# hint: Disable this message with "git config set advice.defaultBranchName false"
# Subtest: staging identifies the built code and only the snapshot actually recorded after restore
ok 20 - staging identifies the built code and only the snapshot actually recorded after restore
  ---
  duration_ms: 694.716041
  type: 'test'
  ...
# Subtest: staging distinguishes frontend startup source from the backend build and records the checkout tree
ok 21 - staging distinguishes frontend startup source from the backend build and records the checkout tree
  ---
  duration_ms: 350.707958
  type: 'test'
  ...
# Subtest: staging manages gateway launch, loopback health and stop without copying credentials
ok 22 - staging manages gateway launch, loopback health and stop without copying credentials
  ---
  duration_ms: 25.793084
  type: 'test'
  ...
# Subtest: canonical staging configures student citation files in the same private root as immutable textbook sources
ok 23 - canonical staging configures student citation files in the same private root as immutable textbook sources
  ---
  duration_ms: 93.04975
  type: 'test'
  ...
# Subtest: destructive sync failures invalidate the previous restored source and block start, release and inherit
ok 24 - destructive sync failures invalidate the previous restored source and block start, release and inherit
  ---
  duration_ms: 619.703666
  type: 'test'
  ...
# Subtest: provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
ok 25 - provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
  ---
  duration_ms: 176.700709
  type: 'test'
  ...
1..25
# tests 25
# suites 0
# pass 25
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11984.643417
TAP version 13
# Subtest: missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
ok 1 - missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
  ---
  duration_ms: 13.164417
  type: 'test'
  ...
# Subtest: another task and another overlapping worktree cannot take or stop a live lease
ok 2 - another task and another overlapping worktree cannot take or stop a live lease
  ---
  duration_ms: 3.394167
  type: 'test'
  ...
# Subtest: unknown active environment is read-only until explicit metadata-only claim
ok 3 - unknown active environment is read-only until explicit metadata-only claim
  ---
  duration_ms: 3.870916
  type: 'test'
  ...
# Subtest: same Issue can be reused serially and forged or concurrent operation tokens are refused
ok 4 - same Issue can be reused serially and forged or concurrent operation tokens are refused
  ---
  duration_ms: 2.890833
  type: 'test'
  ...
# Subtest: stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
ok 5 - stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
  ---
  duration_ms: 6.060458
  type: 'test'
  ...
# Subtest: stopped resources can be released without reserving unused ports forever
ok 6 - stopped resources can be released without reserving unused ports forever
  ---
  duration_ms: 3.1235
  type: 'test'
  ...
# Subtest: empty environment without historical source can still stop and explicitly release its unused reservation
ok 7 - empty environment without historical source can still stop and explicitly release its unused reservation
  ---
  duration_ms: 5.175625
  type: 'test'
  ...
# Subtest: released running database accepts an explicit sync; unexpected app occupation blocks takeover
ok 8 - released running database accepts an explicit sync; unexpected app occupation blocks takeover
  ---
  duration_ms: 3.561959
  type: 'test'
  ...
# Subtest: explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
ok 9 - explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
  ---
  duration_ms: 3.109584
  type: 'test'
  ...
# Subtest: frontend migration rejects implicit inheritance, other owners and changes to other resources
ok 10 - frontend migration rejects implicit inheritance, other owners and changes to other resources
  ---
  duration_ms: 4.596083
  type: 'test'
  ...
# Subtest: frontend migration rejects occupied new resources and changed snapshot identity
ok 11 - frontend migration rejects occupied new resources and changed snapshot identity
  ---
  duration_ms: 3.764917
  type: 'test'
  ...
# Subtest: explicitly released environment can change only gateway mode before inherit or sync without stopping PG
ok 12 - explicitly released environment can change only gateway mode before inherit or sync without stopping PG
  ---
  duration_ms: 4.575125
  type: 'test'
  ...
# Subtest: gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
ok 13 - gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
  ---
  duration_ms: 3.592583
  type: 'test'
  ...
# Subtest: gateway mode transfer probes old and new gateway resources and rejects either occupied set
ok 14 - gateway mode transfer probes old and new gateway resources and rejects either occupied set
  ---
  duration_ms: 7.338208
  type: 'test'
  ...
# Subtest: owner and instance resource definitions reject empty identity and ambiguous ports
ok 15 - owner and instance resource definitions reject empty identity and ambiguous ports
  ---
  duration_ms: 1.039333
  type: 'test'
  ...
# Subtest: independent instances using the same managed gateway port cannot overlap
ok 16 - independent instances using the same managed gateway port cannot overlap
  ---
  duration_ms: 2.876375
  type: 'test'
  ...
# Subtest: explicit shared gateway mode holds only its independent app resources
ok 17 - explicit shared gateway mode holds only its independent app resources
  ---
  duration_ms: 2.83425
  type: 'test'
  ...
# Subtest: shared gateway shell checks health without starting, claiming or stopping its forwarding
ok 18 - shared gateway shell checks health without starting, claiming or stopping its forwarding
  ---
  duration_ms: 26.643541
  type: 'test'
  ...
# Subtest: shell reserves the managed gateway port and blocks unreadable config before mutations
ok 19 - shell reserves the managed gateway port and blocks unreadable config before mutations
  ---
  duration_ms: 58.004917
  type: 'test'
  ...
# Subtest: CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
ok 20 - CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
  ---
  duration_ms: 2922.103833
  type: 'test'
  ...
# Subtest: CLI frontend migration retains child authentication and does not touch the old port occupant
ok 21 - CLI frontend migration retains child authentication and does not touch the old port occupant
  ---
  duration_ms: 1527.587875
  type: 'test'
  ...
# Subtest: CLI status claim only writes ownership metadata and leaves external services untouched
ok 22 - CLI status claim only writes ownership metadata and leaves external services untouched
  ---
  duration_ms: 1168.397041
  type: 'test'
  ...
# Subtest: status from another checkout probes the registered environment labels and shows its actual source
ok 23 - status from another checkout probes the registered environment labels and shows its actual source
  ---
  duration_ms: 1100.065375
  type: 'test'
  ...
# Subtest: probe failures do not classify inaccessible services as absent
ok 24 - probe failures do not classify inaccessible services as absent
  ---
  duration_ms: 523.525959
  type: 'test'
  ...
# Subtest: expired or unreadable records never allow takeover; isolated resource sets can coexist
ok 25 - expired or unreadable records never allow takeover; isolated resource sets can coexist
  ---
  duration_ms: 7.806417
  type: 'test'
  ...
# Subtest: shell hook blocks unowned active services before postgres or stop is invoked
ok 26 - shell hook blocks unowned active services before postgres or stop is invoked
  ---
  duration_ms: 24.249333
  type: 'test'
  ...
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202949924
# Subtest: reaped review groups may report EPERM without discarding the completed result
ok 27 - reaped review groups may report EPERM without discarding the completed result
  ---
  duration_ms: 391.275875
  type: 'test'
  ...
# Subtest: EPERM for a live review process group still blocks instead of accepting a result
ok 28 - EPERM for a live review process group still blocks instead of accepting a result
  ---
  duration_ms: 1156.381625
  type: 'test'
  ...
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202950200
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202950461
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202950461/receipt.json
# 复用同一输入的独立审查通过凭据：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202950461/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202951743
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202951743/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202952211
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202952211/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202952760
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202953133
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202953133/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / available-model / medium；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202954809
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202954809/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202955567
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202955567/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202956274
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202956274/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202956993
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202956993/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202957516
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202957516/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202958023
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202958023/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202958576
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202958576/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202959086
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202959086/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202959737
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202959737/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202960344
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202960344/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202960833
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202960833/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202961303
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202961303/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202961998
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202961998/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202962642
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202962642/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202963298
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202963298/receipt.json
# 自动启动独立 Standards / Spec 审查：fb71356b24b786265e1259cade1f58efca997629；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202964160
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fb71356b24b786265e1259cade1f58efca997629-1793202964160/receipt.json
# 自动启动独立 Standards / Spec 审查：1b818d8348e3019989655bdd708ad95e4996e5bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/1b818d8348e3019989655bdd708ad95e4996e5bc-1793202964869
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/1b818d8348e3019989655bdd708ad95e4996e5bc-1793202964869/receipt.json
# 自动启动独立 Standards / Spec 审查：7facb4aa237d7dd8e9650a4dd7b755445eecf6aa；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/7facb4aa237d7dd8e9650a4dd7b755445eecf6aa-1793202965624
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/7facb4aa237d7dd8e9650a4dd7b755445eecf6aa-1793202965624/receipt.json
# 自动启动独立 Standards / Spec 审查：047800e03b914b5bb615982a47e4b39d44a0ee89；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/047800e03b914b5bb615982a47e4b39d44a0ee89-1793202966265
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/047800e03b914b5bb615982a47e4b39d44a0ee89-1793202966265/receipt.json
# 自动启动独立 Standards / Spec 审查：047800e03b914b5bb615982a47e4b39d44a0ee89；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/047800e03b914b5bb615982a47e4b39d44a0ee89-1793202967000
# 增量复核：fe4b54ee82f91767f94607a427406c9aed720c7d；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fe4b54ee82f91767f94607a427406c9aed720c7d-1793202967495
# 增量复核：fe4b54ee82f91767f94607a427406c9aed720c7d；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fe4b54ee82f91767f94607a427406c9aed720c7d-1793202968256
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fe4b54ee82f91767f94607a427406c9aed720c7d-1793202968256/receipt.json
# 复用同一输入的独立审查通过凭据：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fe4b54ee82f91767f94607a427406c9aed720c7d-1793202968256/receipt.json
# 自动启动独立 Standards / Spec 审查：fe4b54ee82f91767f94607a427406c9aed720c7d；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fe4b54ee82f91767f94607a427406c9aed720c7d-1793202970860
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-Sg8HF3/.runtime/pr-agent-review/fe4b54ee82f91767f94607a427406c9aed720c7d-1793202970860/receipt.json
# (node:47439) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
ok 29 - fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
  ---
  duration_ms: 25501.167875
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 30 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 361.443708
  type: 'test'
  ...
# Subtest: review selection is explicit and validates input without guessing model availability
ok 31 - review selection is explicit and validates input without guessing model availability
  ---
  duration_ms: 0.828167
  type: 'test'
  ...
# Subtest: explicit CLI binary is an absolute path and is never silently replaced
ok 32 - explicit CLI binary is an absolute path and is never silently replaced
  ---
  duration_ms: 0.408958
  type: 'test'
  ...
# Subtest: review source requires linked Issue, tracked Spec and explicit AC scope
ok 33 - review source requires linked Issue, tracked Spec and explicit AC scope
  ---
  duration_ms: 0.604084
  type: 'test'
  ...
# Subtest: zero process exit or overall pass does not override blockers, missing evidence or stale identity
ok 34 - zero process exit or overall pass does not override blockers, missing evidence or stale identity
  ---
  duration_ms: 0.337625
  type: 'test'
  ...
# Subtest: follow-up deltas preserve changed and removed requirements while omitting unchanged comments
ok 35 - follow-up deltas preserve changed and removed requirements while omitting unchanged comments
  ---
  duration_ms: 1.202625
  type: 'test'
  ...
# Subtest: native hook denies direct PR commands but permits read-only commands and formal entry
ok 36 - native hook denies direct PR commands but permits read-only commands and formal entry
  ---
  duration_ms: 402.37575
  type: 'test'
  ...
# Subtest: installation preserves other hooks and does not create native trust
ok 37 - installation preserves other hooks and does not create native trust
  ---
  duration_ms: 47.911167
  type: 'test'
  ...
# Subtest: in-progress attempts and unpublished submissions never become failed or lost students
ok 38 - in-progress attempts and unpublished submissions never become failed or lost students
  ---
  duration_ms: 2.735417
  type: 'test'
  ...
# Subtest: module visitors, actions and AI calls retain separate units and do not form an invented funnel
ok 39 - module visitors, actions and AI calls retain separate units and do not form an invented funnel
  ---
  duration_ms: 0.213416
  type: 'test'
  ...
# Subtest: identity and content fields from aggregate exports are never copied into a report
ok 40 - identity and content fields from aggregate exports are never copied into a report
  ---
  duration_ms: 0.425542
  type: 'test'
  ...
# Subtest: empty cohorts stay unavailable rather than yielding zero percent or top exits
ok 41 - empty cohorts stay unavailable rather than yielding zero percent or top exits
  ---
  duration_ms: 0.592625
  type: 'test'
  ...
# Subtest: missing source or incompatible cohorts reject an apparently valid success report
ok 42 - missing source or incompatible cohorts reject an apparently valid success report
  ---
  duration_ms: 0.625
  type: 'test'
  ...
# Subtest: collection gaps and unknown deployed version remain visible
ok 43 - collection gaps and unknown deployed version remain visible
  ---
  duration_ms: 0.3215
  type: 'test'
  ...
# Subtest: the command accepts a real dashboard envelope and writes only sanitized reports
ok 44 - the command accepts a real dashboard envelope and writes only sanitized reports
  ---
  duration_ms: 60.09775
  type: 'test'
  ...
# Subtest: offline COPY keeps attempt cohort through later submissions, exclusions and PII private
ok 45 - offline COPY keeps attempt cohort through later submissions, exclusions and PII private
  ---
  duration_ms: 1.080667
  type: 'test'
  ...
# Subtest: snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
ok 46 - snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
  ---
  duration_ms: 1.38975
  type: 'test'
  ...
# Subtest: snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
ok 47 - snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
  ---
  duration_ms: 646.384542
  type: 'test'
  ...
# Subtest: prepare exports four immutable cases with independent facts and no fabricated review
ok 48 - prepare exports four immutable cases with independent facts and no fabricated review
  ---
  duration_ms: 1.48025
  type: 'test'
  ...
# 已准备4个固定用例：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-PKh89H/prepared/teaching-packet.json；真实模型与教师审核未运行。
# 教学回放：pending；教师校准：pending；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-PKh89H/scored/teaching-report.json
# 教学回放：failed；教师校准：pending；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-PKh89H/failed/teaching-report.json
# Subtest: CLI keeps unrun/controlled evidence pending and blocks a critical failure
ok 49 - CLI keeps unrun/controlled evidence pending and blocks a critical failure
  ---
  duration_ms: 11.605917
  type: 'test'
  ...
# Subtest: correct final grading cannot hide an incorrect explanation of a valid step
ok 50 - correct final grading cannot hide an incorrect explanation of a valid step
  ---
  duration_ms: 0.587084
  type: 'test'
  ...
# Subtest: missing reply or unassessed criteria remains pending, never teaching success
ok 51 - missing reply or unassessed criteria remains pending, never teaching success
  ---
  duration_ms: 0.294792
  type: 'test'
  ...
# Subtest: mismatched suite, duplicated cases and invented review criteria are rejected
ok 52 - mismatched suite, duplicated cases and invented review criteria are rejected
  ---
  duration_ms: 0.293541
  type: 'test'
  ...
# Subtest: only complete real model evidence with a version can pass the replay batch
ok 53 - only complete real model evidence with a version can pass the replay batch
  ---
  duration_ms: 0.401084
  type: 'test'
  ...
# Subtest: a reply to another problem cannot count as the fixed replay case
ok 54 - a reply to another problem cannot count as the fixed replay case
  ---
  duration_ms: 0.125125
  type: 'test'
  ...
# Subtest: fixed replay calls the provided seam in order and preserves a failed case without leaking errors
ok 55 - fixed replay calls the provided seam in order and preserves a failed case without leaking errors
  ---
  duration_ms: 1.566292
  type: 'test'
  ...
1..55
# tests 55
# suites 0
# pass 55
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 27464.3535
TAP version 13
# Subtest: 提交三个结构化 JSON，保留目标、归档来源与服务端回执
ok 1 - 提交三个结构化 JSON，保留目标、归档来源与服务端回执
  ---
  duration_ms: 12.259333
  type: 'test'
  ...
# Subtest: 题卡指向不同原书时，本地校验失败且不会请求服务器
ok 2 - 题卡指向不同原书时，本地校验失败且不会请求服务器
  ---
  duration_ms: 1.963333
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
ok 3 - 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.617
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
ok 4 - 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.208458
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
ok 5 - 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.052209
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 6 - 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.03375
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
ok 7 - 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.035208
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
ok 8 - 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.035833
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
ok 9 - 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.026125
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 10 - 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.026083
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
ok 11 - 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.2085
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
ok 12 - 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.2105
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
ok 13 - 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.064833
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
ok 14 - 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.02625
  type: 'test'
  ...
# Subtest: 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
ok 15 - 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
  ---
  duration_ms: 0.085167
  type: 'test'
  ...
# Subtest: 每条引用都需要对应访问证据，不能只检查其中一个链接
ok 16 - 每条引用都需要对应访问证据，不能只检查其中一个链接
  ---
  duration_ms: 0.0465
  type: 'test'
  ...
# Subtest: 计划模式列出完整部署与验收阶段，不访问文件或网络
ok 17 - 计划模式列出完整部署与验收阶段，不访问文件或网络
  ---
  duration_ms: 0.399208
  type: 'test'
  ...
# Subtest: CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
ok 18 - CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
  ---
  duration_ms: 33.445916
  type: 'test'
  ...
# Subtest: 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
ok 19 - 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
  ---
  duration_ms: 0.394916
  type: 'test'
  ...
# Subtest: 即使用例自身报告 PASS，混入其他教材来源也不能放行
ok 20 - 即使用例自身报告 PASS，混入其他教材来源也不能放行
  ---
  duration_ms: 0.110333
  type: 'test'
  ...
# Subtest: 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
ok 21 - 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
  ---
  duration_ms: 0.032667
  type: 'test'
  ...
# Subtest: 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
ok 22 - 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
  ---
  duration_ms: 4.278125
  type: 'test'
  ...
# Subtest: quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
ok 23 - quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
  ---
  duration_ms: 0.611833
  type: 'test'
  ...
# Subtest: source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
ok 24 - source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
  ---
  duration_ms: 8.166042
  type: 'test'
  ...
# Subtest: 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
ok 25 - 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
  ---
  duration_ms: 5.567667
  type: 'test'
  ...
# Subtest: 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
ok 26 - 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 1.923584
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
ok 27 - 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 1.652167
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
ok 28 - 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 1.818
  type: 'test'
  ...
# Subtest: package contract rejects missing pages, foreign relations, approval and escaped assets
ok 29 - package contract rejects missing pages, foreign relations, approval and escaped assets
  ---
  duration_ms: 2.312083
  type: 'test'
  ...
# Subtest: schema length constraints block before artifact writing
ok 30 - schema length constraints block before artifact writing
  ---
  duration_ms: 1.461375
  type: 'test'
  ...
# Subtest: bbox tolerance does not normalize text, other numbers or page identity
ok 31 - bbox tolerance does not normalize text, other numbers or page identity
  ---
  duration_ms: 0.409625
  type: 'test'
  ...
# Subtest: local source checksum and realpath checks reject modified files
ok 32 - local source checksum and realpath checks reject modified files
  ---
  duration_ms: 5.732292
  type: 'test'
  ...
# Subtest: file transfer publishes only verified files and resumes after interruption
ok 33 - file transfer publishes only verified files and resumes after interruption
  ---
  duration_ms: 26.968917
  type: 'test'
  ...
# Subtest: transfer hash mismatch and symlink paths never publish bad input
ok 34 - transfer hash mismatch and symlink paths never publish bad input
  ---
  duration_ms: 7.764708
  type: 'test'
  ...
# Subtest: request framing handles arbitrary boundaries and rejects trailing bytes
ok 35 - request framing handles arbitrary boundaries and rejects trailing bytes
  ---
  duration_ms: 0.37775
  type: 'test'
  ...
# Subtest: ready replay goes straight to verify with zero transfers or writes
ok 36 - ready replay goes straight to verify with zero transfers or writes
  ---
  duration_ms: 0.611209
  type: 'test'
  ...
# Subtest: retry transfers only missing assets and fences runtime and target snapshot
ok 37 - retry transfers only missing assets and fences runtime and target snapshot
  ---
  duration_ms: 0.663417
  type: 'test'
  ...
# Subtest: concurrent/busy and failed transfer stop without a database write
ok 38 - concurrent/busy and failed transfer stop without a database write
  ---
  duration_ms: 0.532542
  type: 'test'
  ...
# Subtest: diagnostics redact arbitrary ORM errors and credentials
ok 39 - diagnostics redact arbitrary ORM errors and credentials
  ---
  duration_ms: 0.165125
  type: 'test'
  ...
# Subtest: wrong DB and incompatible runtime are rejected before file inspection
ok 40 - wrong DB and incompatible runtime are rejected before file inspection
  ---
  duration_ms: 0.475625
  type: 'test'
  ...
# Subtest: existing manual edits in an unsealed candidate cannot be overwritten
ok 41 - existing manual edits in an unsealed candidate cannot be overwritten
  ---
  duration_ms: 0.807792
  type: 'test'
  ...
# Subtest: promotion failure rolls back pages; retry resumes same version and ready replay is read-only
ok 42 - promotion failure rolls back pages; retry resumes same version and ready replay is read-only
  ---
  duration_ms: 3.419375
  type: 'test'
  ...
# Subtest: changed teacher text, source or active target prevents successful readback/write
ok 43 - changed teacher text, source or active target prevents successful readback/write
  ---
  duration_ms: 2.467542
  type: 'test'
  ...
# Subtest: readback detects altered private body even if its stored content hash was not updated
ok 44 - readback detects altered private body even if its stored content hash was not updated
  ---
  duration_ms: 3.03325
  type: 'test'
  ...
# Subtest: version-level course binding is protected even when course default KB is unset
ok 45 - version-level course binding is protected even when course default KB is unset
  ---
  duration_ms: 0.425959
  type: 'test'
  ...
# Subtest: preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
ok 46 - preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
  ---
  duration_ms: 0.749375
  type: 'test'
  ...
# Subtest: readback rejects source, display and relationship drift with unchanged body hashes
ok 47 - readback rejects source, display and relationship drift with unchanged body hashes
  ---
  duration_ms: 5.508917
  type: 'test'
  ...
# Subtest: default course binding and stale expected ready pointer block before promotion
ok 48 - default course binding and stale expected ready pointer block before promotion
  ---
  duration_ms: 3.439458
  type: 'test'
  ...
# Subtest: metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
ok 49 - metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
  ---
  duration_ms: 0.956208
  type: 'test'
  ...
1..49
# tests 49
# suites 0
# pass 49
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 113.82325
TAP version 13
# Subtest: Pi upgrade restores old service after cleanup failure
ok 1 - Pi upgrade restores old service after cleanup failure
  ---
  duration_ms: 577.208833
  type: 'test'
  ...
# Subtest: Pi upgrade restores old service after backup failure
ok 2 - Pi upgrade restores old service after backup failure
  ---
  duration_ms: 339.092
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
# duration_ms 948.807792
TAP version 13
# Subtest: OCR release none: capability before URL switch and reversible candidate
ok 1 - OCR release none: capability before URL switch and reversible candidate
  ---
  duration_ms: 553.568542
  type: 'test'
  ...
# Subtest: OCR release build: capability before URL switch and reversible candidate
ok 2 - OCR release build: capability before URL switch and reversible candidate
  ---
  duration_ms: 198.258125
  type: 'test'
  ...
# Subtest: OCR release start: capability before URL switch and reversible candidate
ok 3 - OCR release start: capability before URL switch and reversible candidate
  ---
  duration_ms: 292.339125
  type: 'test'
  ...
# Subtest: OCR release probe: capability before URL switch and reversible candidate
ok 4 - OCR release probe: capability before URL switch and reversible candidate
  ---
  duration_ms: 329.532083
  type: 'test'
  ...
# Subtest: OCR release foreign: capability before URL switch and reversible candidate
ok 5 - OCR release foreign: capability before URL switch and reversible candidate
  ---
  duration_ms: 246.294916
  type: 'test'
  ...
# Subtest: the domestic entrypoint runs OCR before backend startup and includes compensation
ok 6 - the domestic entrypoint runs OCR before backend startup and includes compensation
  ---
  duration_ms: 1.092875
  type: 'test'
  ...
1..6
# tests 6
# suites 0
# pass 6
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1654.313417
TAP version 13
# Subtest: backup and preflight precede maintenance; stop precedes SQL and recording
ok 1 - backup and preflight precede maintenance; stop precedes SQL and recording
  ---
  duration_ms: 1.314583
  type: 'test'
  ...
# Subtest: failure at verifyBackup does not continue or restart old code
ok 2 - failure at verifyBackup does not continue or restart old code
  ---
  duration_ms: 0.389667
  type: 'test'
  ...
# Subtest: failure at preflight does not continue or restart old code
ok 3 - failure at preflight does not continue or restart old code
  ---
  duration_ms: 0.096958
  type: 'test'
  ...
# Subtest: failure at stop does not continue or restart old code
ok 4 - failure at stop does not continue or restart old code
  ---
  duration_ms: 0.132167
  type: 'test'
  ...
# Subtest: failure at apply does not continue or restart old code
ok 5 - failure at apply does not continue or restart old code
  ---
  duration_ms: 0.124625
  type: 'test'
  ...
# Subtest: failure at resolve does not continue or restart old code
ok 6 - failure at resolve does not continue or restart old code
  ---
  duration_ms: 0.127542
  type: 'test'
  ...
# Subtest: completed release does not repeat namespace exchange
ok 7 - completed release does not repeat namespace exchange
  ---
  duration_ms: 0.09825
  type: 'test'
  ...
# Subtest: only the known frozen legacy projection failure is reset before continuing
ok 8 - only the known frozen legacy projection failure is reset before continuing
  ---
  duration_ms: 0.077875
  type: 'test'
  ...
# Subtest: an unrelated failed migration remains blocked
ok 9 - an unrelated failed migration remains blocked
  ---
  duration_ms: 0.248417
  type: 'test'
  ...
# Subtest: committed SQL without migration receipt fails closed rather than exchanging again
ok 10 - committed SQL without migration receipt fails closed rather than exchanging again
  ---
  duration_ms: 0.451667
  type: 'test'
  ...
# Subtest: actual release rollback keeps maintenance and never restores/restarts the old application
ok 11 - actual release rollback keeps maintenance and never restores/restarts the old application
  ---
  duration_ms: 7.670375
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 59.601917
TAP version 13
# Subtest: gateway npm test runs with only the files actually copied into its Docker image
ok 1 - gateway npm test runs with only the files actually copied into its Docker image
  ---
  duration_ms: 2099.103916
  type: 'test'
  ...
# Subtest: chat backend parsing normalizes quotes, whitespace, and case
ok 2 - chat backend parsing normalizes quotes, whitespace, and case
  ---
  duration_ms: 26.122833
  type: 'test'
  ...
# Subtest: chat backend defaults to direct and rejects unsupported values
ok 3 - chat backend defaults to direct and rejects unsupported values
  ---
  duration_ms: 73.022833
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2131.446042
TAP version 13
# Subtest: speech diagnostics distinguish known WAV and download failures
ok 1 - speech diagnostics distinguish known WAV and download failures
  ---
  duration_ms: 0.36975
  type: 'test'
  ...
# Subtest: speech diagnostics never echo arbitrary provider messages or codes
ok 2 - speech diagnostics never echo arbitrary provider messages or codes
  ---
  duration_ms: 0.056125
  type: 'test'
  ...
# Subtest: speech diagnostics run when the immutable release is invoked through current symlink
ok 3 - speech diagnostics run when the immutable release is invoked through current symlink
  ---
  duration_ms: 24.4315
  type: 'test'
  ...
# Subtest: WAV structural diagnostics only emit bounded integer metadata
ok 4 - WAV structural diagnostics only emit bounded integer metadata
  ---
  duration_ms: 0.157208
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 57.926166
TAP version 13
# Subtest: explicit all/off and ordinary keep; credentials stay at the gateway
ok 1 - explicit all/off and ordinary keep; credentials stay at the gateway
  ---
  duration_ms: 127.656125
  type: 'test'
  ...
# Subtest: ordinary domestic releases close optional voice configuration stdin
ok 2 - ordinary domestic releases close optional voice configuration stdin
  ---
  duration_ms: 0.156
  type: 'test'
  ...
# Subtest: one DashScope key provisions the domestic gateway and binds only its access secret to the business service
ok 3 - one DashScope key provisions the domestic gateway and binds only its access secret to the business service
  ---
  duration_ms: 64.8005
  type: 'test'
  ...
# Subtest: domestic gateway provisioning fails closed without the one required provider key
ok 4 - domestic gateway provisioning fails closed without the one required provider key
  ---
  duration_ms: 21.757417
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 162.246583
AI 网关发布失败，回滚到: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.q30cYwJxqk/releases/old-release
AI 网关发布失败，回滚到: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.q30cYwJxqk/releases/old-release
AI 网关回滚后的可用性探针失败，服务需要人工介入
旧网关发布缺少可核对的回滚清单: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.q30cYwJxqk/releases/legacy-release/runtime.env；请先从该旧版本及实际配置恢复清单
AI 网关启动健康检查失败
ai-gateway release rollback contract passed
TAP version 13
# Subtest: CI 只在本地执行，不恢复已删除的云端测试工作流
ok 1 - CI 只在本地执行，不恢复已删除的云端测试工作流
  ---
  duration_ms: 0.756584
  type: 'test'
  ...
# Subtest: 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
ok 2 - 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
  ---
  duration_ms: 0.918959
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
# duration_ms 587.222375
