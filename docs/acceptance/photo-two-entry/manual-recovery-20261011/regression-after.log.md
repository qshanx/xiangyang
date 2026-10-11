TAP version 13
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e62ababf-62fd-404b-b555-5b1dd8778632","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c6958e46-9394-4a5c-a1d2-61dcddf89938","attempt":1,"modelId":1,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b8f2c79f-d7de-419c-93d1-b102a12d3be9","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7d0ed793-9e4e-4fcb-b015-9743bfc498e7","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ed44f951-a05c-4a1c-a6a5-3c275e005183","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6860084b-e42d-45d4-b47b-9209557e0fb9","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"971da3c0-5c88-4119-a61e-c1836452a92a","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a83c784b-76b1-4db5-ac20-25196bc68f86","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# Subtest: manual source edits survive reference and provider failures through retry and collection
    # Subtest: unsolvable
    ok 1 - unsolvable
      ---
      duration_ms: 223.425
      type: 'test'
      ...
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"52d2b487-4171-477d-8f7e-b8977d5ee757","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3eeb9d9e-2d76-4cc5-99b5-638efc1a9591","attempt":1,"modelId":2,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3eadcdb7-5997-4c72-ba97-00cd32c4385f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"22f590fe-e3a2-456f-bcb3-92b55cb9d205","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"17a1aaf5-00d4-4be5-8ce2-23926b5f2fb1","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 18302  - 10/11/2026, 10:16:40 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"bbedb819-1fde-4843-aeeb-604b60483041","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
    # Subtest: connection
    ok 2 - connection
      ---
      duration_ms: 146.429
      type: 'test'
      ...
    1..2
ok 1 - manual source edits survive reference and provider failures through retry and collection
  ---
  duration_ms: 370.5865
  type: 'test'
  ...
1..1
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3054.733584
