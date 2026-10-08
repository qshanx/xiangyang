TAP version 13
# {"suite":"grade9-teacher-reviewable-sync","phase":"rollback","subject":"math","oldVersionRef":"document-version:701:1","candidateVersionRef":"document-version:701:2","oldStatus":"ready","candidateStatus":"building","activeOldBindings":30,"candidateBindings":0}
# {"suite":"grade9-teacher-reviewable-sync","phase":"retry","subject":"math","oldVersionRef":"document-version:701:1","candidateVersionRef":"document-version:701:2","rootCurrentReadyVersionId":2,"activeCandidateBindings":30,"retiredOldBindings":30}
# {"suite":"grade9-teacher-reviewable-sync","phase":"stale-ready-replay-rejected","subject":"math","replayVersionRef":"document-version:701:2","currentVersionRef":"document-version:701:3","replayStatus":"ready","activeBindingsUnchanged":30,"visibleStateUnchanged":true}
# {"suite":"grade9-teacher-reviewable-sync","phase":"rollback","subject":"english","oldVersionRef":"document-version:731:1","candidateVersionRef":"document-version:731:2","oldStatus":"ready","candidateStatus":"building","activeOldBindings":20,"candidateBindings":0}
# {"suite":"grade9-teacher-reviewable-sync","phase":"retry","subject":"english","oldVersionRef":"document-version:731:1","candidateVersionRef":"document-version:731:2","rootCurrentReadyVersionId":5,"activeCandidateBindings":20,"retiredOldBindings":20}
# {"suite":"grade9-teacher-reviewable-sync","phase":"stale-ready-replay-rejected","subject":"english","replayVersionRef":"document-version:731:2","currentVersionRef":"document-version:731:3","replayStatus":"ready","activeBindingsUnchanged":20,"visibleStateUnchanged":true}
# Subtest: PostgreSQL: Grade 9 reviewed math and English promotion rolls back course synchronization atomically and switches only on retry
ok 1 - PostgreSQL: Grade 9 reviewed math and English promotion rolls back course synchronization atomically and switches only on retry
  ---
  duration_ms: 1432.081584
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4201.763458
