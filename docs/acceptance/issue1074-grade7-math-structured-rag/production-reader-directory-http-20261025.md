# 验收执行记录

本记录只供审查，未被运行时代码消费。原始JSON字节SHA256：`94a9b76020e28d507c049066d4657f49e6d0ffc68cce1ac85cb7bd1543be9588`。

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
      "versionOutlineRows": 0,
      "activeGrantStatus": 200,
      "inactiveGrantStatus": 403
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
    "authorizedFileSha256": "c2903b17e70d7f0c219ec2b0eb9f4f6700816532843b8dc50d2a90b4f8ede45d",
    "replayedSameVersion": true
  },
  "commit": "93f939fd+generic-fixture-correction",
  "environment": {
    "database": "isolated local PostgreSQL only",
    "service": "Nest HTTP fixture with deterministic vector and quality gates",
    "sourcePdf": "synthetic two-page fixture"
  },
  "sourceBundle": {
    "status": 201,
    "bundleRef": "curriculum-source-bundle:18dfa48c-78d1-45f3-a838-a1224b01aaa6"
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
  },
  "executionIdentity": {
    "baseCommit": "93f939fd0815b40686fdae460da7a3b0c651986b",
    "workingTreeChanges": [
      "backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts"
    ],
    "kind": "single failing HTTP case diagnostic, not CI release proof",
    "sourceSha256": {
      "backend/src/knowledge-admin/knowledge-admin.service.ts": "320acb11bda326ccc7d21b32c247059ae6e9737a8db01aa695bdcfcee009aeb4",
      "backend/src/outline/outline.service.ts": "7dafeb2d69189f726df7c0015b715fbd96335472ef8afd373de5b5aae3b74073",
      "backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts": "ca66ad70de310162d5b07785406a964e9805e91e63b9819f6cac3ab48b9bc4c8"
    }
  }
}
```
