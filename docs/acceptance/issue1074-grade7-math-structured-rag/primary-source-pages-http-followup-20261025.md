# #1074 共页与图号定位的真实 HTTP 原始读回

关联 #1074；Spec AC-09。固定干净提交 ecba6d264b9c1f0ef461627d23446928dc1ab115，正常 Nest Controller＋临时本地 PostgreSQL，通过正式导入生成合成 ready 版本，不连接生产。唯一选择该 HTTP 测试，1/1、零跳过；报告新增 sourcePageEnds 和实际 SourceCitation 身份/精确图页，ready contents 未变。当前后端业务源与已通过 cd9c 的源指纹一致，只扩充证据记录。此处不代生产模型/阅读验收。

执行命令：`LOCAL_CI_TEST_FILES=["test/grade7-math-structured-rag-http.postgres.integration.spec.ts"] ISSUE1074_EVIDENCE_PATH=<私有路径> ISSUE1074_EVIDENCE_COMMIT=<完整SHA> bash backend/scripts/test-with-isolated-postgres.sh --ci`。正式默认部分CI另记录，本单例不签发发布证明。原始日志围栏仅去除行末空格。

## review-native-http-targeted-ecba.log

SHA256：`74980d40ebbb0c23e9312d50222be7e875a6cdd784e236e8bd1cb75281fc41e4`。

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1599.891125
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
# duration_ms 15078.600834
```

## review-native-http-targeted-ecba.json

SHA256：`669c42cfef2c1993b89a75831f2c1fad2a7580d26224afde039d241a39240929`。

```json
{
  "evidenceSchema": "xiangyang.issue1074.isolated-http-readback/v1",
  "nativeV18": {
    "directoryProjection": {
      "documentId": 2,
      "documentKind": "generic",
      "status": 200,
      "versionRef": "document-version:2:1",
      "chapters": 1,
      "chapterLabel": "第一章",
      "chapterTitle": "图形初步",
      "sections": 2,
      "sourcePages": [
        1,
        2
      ],
      "sourcePageEnds": [
        2,
        2
      ],
      "versionOutlineRows": 0,
      "activeGrantStatus": 200,
      "inactiveGrantStatus": 403
    },
    "figureLocation": {
      "chunkId": 8,
      "documentId": 2,
      "documentVersionId": 8,
      "documentVersionRef": "document-version:2:1",
      "fileHash": "ed2cdc1f4e559a2c59e6bc2d5598162a815a18453eeae1ddb32d2cd298be0f0c",
      "pageStart": 1,
      "pageEnd": 1,
      "readyContentsUnchanged": true
    },
    "versionRef": "document-version:1:7",
    "counts": {
      "figures": 1,
      "lessons": 2,
      "sourcePages": 2,
      "sourceBlocks": 4,
      "lessonModules": 8,
      "questionCards": 2,
      "knowledgePoints": 1
    },
    "contents": 17,
    "chunks": 1,
    "exactReadback": true,
    "canonicalDefinitionAndSolutionSpaces": true,
    "crossLesson": {
      "questionLesson": "native:l2",
      "pointRef": "native:k1",
      "pointLesson": "native:l1"
    },
    "unauthorizedStatus": 403,
    "unauthorizedFileStatus": 403,
    "writeDisabledPublishedFileExact": true,
    "activeRole": {
      "inactiveRoleGrantDenied": true,
      "currentRoleGrantReadsSamePdf": true,
      "inactiveSuperDenied": true,
      "unownedRoleDenied": true,
      "currentSuperReadsSamePdf": true
    },
    "legacyFile": {
      "authorizedStatus": 200,
      "unauthorizedStatus": 403,
      "bytesEqual": true
    },
    "authorizedFileSha256": "ed2cdc1f4e559a2c59e6bc2d5598162a815a18453eeae1ddb32d2cd298be0f0c",
    "replayedSameVersion": true
  },
  "commit": "ecba6d264b9c1f0ef461627d23446928dc1ab115",
  "environment": {
    "database": "isolated local PostgreSQL only",
    "service": "Nest HTTP fixture with deterministic vector and quality gates",
    "sourcePdf": "synthetic two-page fixture"
  },
  "sourceBundle": {
    "status": 201,
    "bundleRef": "curriculum-source-bundle:cdec5d81-5f44-48ea-a577-fba2a969f35b"
  },
  "verifiedImport": {
    "accepted": {
      "httpStatus": 201,
      "documentId": 1,
      "importStatus": "building"
    },
    "readyVersion": {
      "versionRef": "document-version:1:1",
      "generation": 1,
      "status": "ready"
    },
    "successfulReplay": {
      "httpStatus": 201,
      "status": "ready",
      "versionRef": "document-version:1:1",
      "reused": true
    },
    "historicalReplay": {
      "httpStatus": 201,
      "status": "ready",
      "versionRef": "document-version:1:1",
      "reused": true,
      "currentVersionRef": "document-version:1:2"
    },
    "reads": {
      "versions": {
        "status": 200,
        "count": 1,
        "versionRef": "document-version:1:1"
      },
      "outline": {
        "status": 200,
        "chapter": "图形初步",
        "section": "图形的全等"
      },
      "content": {
        "status": 200,
        "source": "version_blocks",
        "totalRows": 9,
        "totalChunks": 1,
        "contentTypes": [
          "PAGE",
          "TEXTBOOK_KNOWLEDGE_POINT",
          "TEXTBOOK_LESSON_MODULE",
          "TEXTBOOK_QUESTION_CARD",
          "TEXTBOOK_SOURCE_BLOCK"
        ],
        "questionAnswerKey": null,
        "immutableLegacySaveStatus": 409,
        "legacyRowsBeforeAndAfter": [
          0,
          0,
          0
        ]
      },
      "globallyPermittedOutsiderStatus": 403,
      "unauthenticatedVersionReadStatus": 403
    },
    "database": {
      "contents": 9,
      "ragEligibleBlocks": 2,
      "chunks": 1,
      "chunkHasQuestionCard": false,
      "stableEntities": {
        "contents": [
          {
            "contentRef": "document-content-version:document-version:1:1:0",
            "contentType": "PAGE",
            "pageNumber": 1,
            "structuredKind": null,
            "textbookBlockKey": null,
            "textbookRef": null,
            "chapterRef": null,
            "lessonRef": null,
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:1",
            "contentType": "PAGE",
            "pageNumber": 2,
            "structuredKind": null,
            "textbookBlockKey": null,
            "textbookRef": null,
            "chapterRef": null,
            "lessonRef": null,
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:2",
            "contentType": "TEXTBOOK_SOURCE_BLOCK",
            "pageNumber": 1,
            "structuredKind": "source_block",
            "textbookBlockKey": "source-block:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:3",
            "contentType": "TEXTBOOK_KNOWLEDGE_POINT",
            "pageNumber": 1,
            "structuredKind": "knowledge_point",
            "textbookBlockKey": "knowledge-point:knowledge-point:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:4",
            "contentType": "TEXTBOOK_QUESTION_CARD",
            "pageNumber": 1,
            "structuredKind": "question_card",
            "textbookBlockKey": "question-card:question:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": "question:1",
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:5",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:knowledge",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:6",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:thinking_exchange",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:7",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:worked_example",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:8",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:practice",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          }
        ],
        "blocks": [
          {
            "blockRef": "document-block-version:document-version:1:1:2",
            "blockIndex": 2,
            "ragEligible": true,
            "structuredKind": "source_block",
            "textbookBlockKey": "source-block:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null
          },
          {
            "blockRef": "document-block-version:document-version:1:1:3",
            "blockIndex": 3,
            "ragEligible": true,
            "structuredKind": "knowledge_point",
            "textbookBlockKey": "knowledge-point:knowledge-point:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null
          }
        ],
        "chunks": [
          {
            "chunkRef": "document-chunk-version:document-version:1:1:0",
            "chunkIndex": 0,
            "textbookBlockKeys": [
              "source-block:1",
              "knowledge-point:knowledge-point:1"
            ],
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "structuredKinds": [
              "source_block",
              "knowledge_point"
            ],
            "questionRefs": []
          }
        ]
      },
      "lessonModules": [
        {
          "contentRef": "document-content-version:document-version:1:1:5",
          "lessonModuleRole": "knowledge",
          "ragEligible": false,
          "nodes": [
            {
              "nodeRef": "lesson:1:module:knowledge:node:1",
              "order": 1,
              "kind": "knowledge_point",
              "entityRef": "knowledge-point:1",
              "sourceBlockRefs": [
                "source-block:1"
              ],
              "figureRefs": [
                "figure:1"
              ],
              "contentRole": null
            }
          ]
        },
        {
          "contentRef": "document-content-version:document-version:1:1:6",
          "lessonModuleRole": "thinking_exchange",
          "ragEligible": false,
          "nodes": []
        },
        {
          "contentRef": "document-content-version:document-version:1:1:7",
          "lessonModuleRole": "worked_example",
          "ragEligible": false,
          "nodes": []
        },
        {
          "contentRef": "document-content-version:document-version:1:1:8",
          "lessonModuleRole": "practice",
          "ragEligible": false,
          "nodes": [
            {
              "nodeRef": "lesson:1:module:practice:node:1",
              "order": 1,
              "kind": "question_card",
              "entityRef": "question:1",
              "sourceBlockRefs": [
                "source-block:1"
              ],
              "figureRefs": [
                "figure:1"
              ],
              "contentRole": null
            }
          ]
        }
      ]
    }
  },
  "recovery": {
    "figureRevision": {
      "versionRef": "document-version:1:2",
      "generation": 2,
      "status": "ready"
    },
    "failedRevision": {
      "versionRef": "document-version:1:3",
      "generation": 3,
      "status": "failed",
      "receiptId": 3
    },
    "retriedRevision": {
      "versionRef": "document-version:1:4",
      "generation": 4,
      "status": "ready",
      "receiptId": 3
    },
    "interruptedRevision": {
      "versionRef": "document-version:1:5",
      "generation": 5,
      "status": "failed",
      "failureCode": "receipt_lease_expired",
      "receiptId": 4
    },
    "resumedRevision": {
      "versionRef": "document-version:1:6",
      "generation": 6,
      "status": "ready",
      "receiptId": 4
    }
  }
}
```

## b65ab336 最终聚焦修复后的同提交 HTTP 复验

干净 b65ab336d690a13254bba7fec3a481e5250b823b，图号检索新增点名文档聚焦后重新实跑同一真实Nest/临时PG用例1/1、零跳过。前节ecba为历史阶段；本节为当前源对应的原始读回，不以旧源指纹冒称未改。后端检索源SHA256：`d4967edcc4b68f82de9d11888be80ebe38152044badfc283698fb24772228337`。

### review-native-http-b65a.log

SHA256：`b87bc1314ac7ebb6fe310b246e2086a0f9e0d516f8295d07c5d2579f668e84bd`。

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 3468.049917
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
# duration_ms 16446.867333
```

### review-native-http-b65a.json

SHA256：`4f49bddc42cbed333d8a7e176a48ced72e4357742a7adda6b0497046d6eb3f87`。

```json
{
  "evidenceSchema": "xiangyang.issue1074.isolated-http-readback/v1",
  "nativeV18": {
    "directoryProjection": {
      "documentId": 2,
      "documentKind": "generic",
      "status": 200,
      "versionRef": "document-version:2:1",
      "chapters": 1,
      "chapterLabel": "第一章",
      "chapterTitle": "图形初步",
      "sections": 2,
      "sourcePages": [
        1,
        2
      ],
      "sourcePageEnds": [
        2,
        2
      ],
      "versionOutlineRows": 0,
      "activeGrantStatus": 200,
      "inactiveGrantStatus": 403
    },
    "figureLocation": {
      "chunkId": 8,
      "documentId": 2,
      "documentVersionId": 8,
      "documentVersionRef": "document-version:2:1",
      "fileHash": "bd28c364f2421b9fe85e356c737949f804178816febf1755681255f11a5ca3cc",
      "pageStart": 1,
      "pageEnd": 1,
      "readyContentsUnchanged": true
    },
    "versionRef": "document-version:1:7",
    "counts": {
      "figures": 1,
      "lessons": 2,
      "sourcePages": 2,
      "sourceBlocks": 4,
      "lessonModules": 8,
      "questionCards": 2,
      "knowledgePoints": 1
    },
    "contents": 17,
    "chunks": 1,
    "exactReadback": true,
    "canonicalDefinitionAndSolutionSpaces": true,
    "crossLesson": {
      "questionLesson": "native:l2",
      "pointRef": "native:k1",
      "pointLesson": "native:l1"
    },
    "unauthorizedStatus": 403,
    "unauthorizedFileStatus": 403,
    "writeDisabledPublishedFileExact": true,
    "activeRole": {
      "inactiveRoleGrantDenied": true,
      "currentRoleGrantReadsSamePdf": true,
      "inactiveSuperDenied": true,
      "unownedRoleDenied": true,
      "currentSuperReadsSamePdf": true
    },
    "legacyFile": {
      "authorizedStatus": 200,
      "unauthorizedStatus": 403,
      "bytesEqual": true
    },
    "authorizedFileSha256": "bd28c364f2421b9fe85e356c737949f804178816febf1755681255f11a5ca3cc",
    "replayedSameVersion": true
  },
  "commit": "b65ab336d690a13254bba7fec3a481e5250b823b",
  "environment": {
    "database": "isolated local PostgreSQL only",
    "service": "Nest HTTP fixture with deterministic vector and quality gates",
    "sourcePdf": "synthetic two-page fixture"
  },
  "sourceBundle": {
    "status": 201,
    "bundleRef": "curriculum-source-bundle:ba1a333d-9a8a-4f07-ae0d-e03132ecf1d8"
  },
  "verifiedImport": {
    "accepted": {
      "httpStatus": 201,
      "documentId": 1,
      "importStatus": "building"
    },
    "readyVersion": {
      "versionRef": "document-version:1:1",
      "generation": 1,
      "status": "ready"
    },
    "successfulReplay": {
      "httpStatus": 201,
      "status": "ready",
      "versionRef": "document-version:1:1",
      "reused": true
    },
    "historicalReplay": {
      "httpStatus": 201,
      "status": "ready",
      "versionRef": "document-version:1:1",
      "reused": true,
      "currentVersionRef": "document-version:1:2"
    },
    "reads": {
      "versions": {
        "status": 200,
        "count": 1,
        "versionRef": "document-version:1:1"
      },
      "outline": {
        "status": 200,
        "chapter": "图形初步",
        "section": "图形的全等"
      },
      "content": {
        "status": 200,
        "source": "version_blocks",
        "totalRows": 9,
        "totalChunks": 1,
        "contentTypes": [
          "PAGE",
          "TEXTBOOK_KNOWLEDGE_POINT",
          "TEXTBOOK_LESSON_MODULE",
          "TEXTBOOK_QUESTION_CARD",
          "TEXTBOOK_SOURCE_BLOCK"
        ],
        "questionAnswerKey": null,
        "immutableLegacySaveStatus": 409,
        "legacyRowsBeforeAndAfter": [
          0,
          0,
          0
        ]
      },
      "globallyPermittedOutsiderStatus": 403,
      "unauthenticatedVersionReadStatus": 403
    },
    "database": {
      "contents": 9,
      "ragEligibleBlocks": 2,
      "chunks": 1,
      "chunkHasQuestionCard": false,
      "stableEntities": {
        "contents": [
          {
            "contentRef": "document-content-version:document-version:1:1:0",
            "contentType": "PAGE",
            "pageNumber": 1,
            "structuredKind": null,
            "textbookBlockKey": null,
            "textbookRef": null,
            "chapterRef": null,
            "lessonRef": null,
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:1",
            "contentType": "PAGE",
            "pageNumber": 2,
            "structuredKind": null,
            "textbookBlockKey": null,
            "textbookRef": null,
            "chapterRef": null,
            "lessonRef": null,
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:2",
            "contentType": "TEXTBOOK_SOURCE_BLOCK",
            "pageNumber": 1,
            "structuredKind": "source_block",
            "textbookBlockKey": "source-block:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:3",
            "contentType": "TEXTBOOK_KNOWLEDGE_POINT",
            "pageNumber": 1,
            "structuredKind": "knowledge_point",
            "textbookBlockKey": "knowledge-point:knowledge-point:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:4",
            "contentType": "TEXTBOOK_QUESTION_CARD",
            "pageNumber": 1,
            "structuredKind": "question_card",
            "textbookBlockKey": "question-card:question:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": "question:1",
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:5",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:knowledge",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:6",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:thinking_exchange",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:7",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:worked_example",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:8",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:practice",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          }
        ],
        "blocks": [
          {
            "blockRef": "document-block-version:document-version:1:1:2",
            "blockIndex": 2,
            "ragEligible": true,
            "structuredKind": "source_block",
            "textbookBlockKey": "source-block:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null
          },
          {
            "blockRef": "document-block-version:document-version:1:1:3",
            "blockIndex": 3,
            "ragEligible": true,
            "structuredKind": "knowledge_point",
            "textbookBlockKey": "knowledge-point:knowledge-point:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null
          }
        ],
        "chunks": [
          {
            "chunkRef": "document-chunk-version:document-version:1:1:0",
            "chunkIndex": 0,
            "textbookBlockKeys": [
              "source-block:1",
              "knowledge-point:knowledge-point:1"
            ],
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "structuredKinds": [
              "source_block",
              "knowledge_point"
            ],
            "questionRefs": []
          }
        ]
      },
      "lessonModules": [
        {
          "contentRef": "document-content-version:document-version:1:1:5",
          "lessonModuleRole": "knowledge",
          "ragEligible": false,
          "nodes": [
            {
              "nodeRef": "lesson:1:module:knowledge:node:1",
              "order": 1,
              "kind": "knowledge_point",
              "entityRef": "knowledge-point:1",
              "sourceBlockRefs": [
                "source-block:1"
              ],
              "figureRefs": [
                "figure:1"
              ],
              "contentRole": null
            }
          ]
        },
        {
          "contentRef": "document-content-version:document-version:1:1:6",
          "lessonModuleRole": "thinking_exchange",
          "ragEligible": false,
          "nodes": []
        },
        {
          "contentRef": "document-content-version:document-version:1:1:7",
          "lessonModuleRole": "worked_example",
          "ragEligible": false,
          "nodes": []
        },
        {
          "contentRef": "document-content-version:document-version:1:1:8",
          "lessonModuleRole": "practice",
          "ragEligible": false,
          "nodes": [
            {
              "nodeRef": "lesson:1:module:practice:node:1",
              "order": 1,
              "kind": "question_card",
              "entityRef": "question:1",
              "sourceBlockRefs": [
                "source-block:1"
              ],
              "figureRefs": [
                "figure:1"
              ],
              "contentRole": null
            }
          ]
        }
      ]
    }
  },
  "recovery": {
    "figureRevision": {
      "versionRef": "document-version:1:2",
      "generation": 2,
      "status": "ready"
    },
    "failedRevision": {
      "versionRef": "document-version:1:3",
      "generation": 3,
      "status": "failed",
      "receiptId": 3
    },
    "retriedRevision": {
      "versionRef": "document-version:1:4",
      "generation": 4,
      "status": "ready",
      "receiptId": 3
    },
    "interruptedRevision": {
      "versionRef": "document-version:1:5",
      "generation": 5,
      "status": "failed",
      "failureCode": "receipt_lease_expired",
      "receiptId": 4
    },
    "resumedRevision": {
      "versionRef": "document-version:1:6",
      "generation": 6,
      "status": "ready",
      "receiptId": 4
    }
  }
}
```
