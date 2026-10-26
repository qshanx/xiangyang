```tap
TAP version 13
# {"diagnostic":"synthetic JSONB vector roundtrip","vectorCount":25,"storedHashMatches":false,"maxAbsDiff":6.938893903907228e-18,"precisions":{"6":{"same":true},"7":{"same":true},"8":{"same":true},"9":{"same":true},"10":{"same":true},"11":{"same":true},"12":{"same":true},"13":{"same":true},"14":{"same":false},"15":{"same":false},"16":{"same":true},"17":{"same":false}}}
# Subtest: isolated real PostgreSQL: exact grade-eight native package vector gate failure preserves old ready; same receipt recovers and replays idempotently
not ok 1 - isolated real PostgreSQL: exact grade-eight native package vector gate failure preserves old ready; same receipt recovers and replays idempotently
  ---
  failureType: 'testCodeFailure'
  error: '已审核教材候选未通过: VECTOR_PROMOTION_VECTOR_HASH_MISMATCH'
  code: 'ERR_TEST_FAILURE'
  name: 'ConflictException'
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
```
