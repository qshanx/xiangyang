{
  "scope": "read-only single-fixture diagnosis; no business source or tracked test modifications",
  "testedHead": "7cb5b85089eaa931c78ee9d97e920b3e54bd3e03",
  "originMain": "eebd27ea98b67ba82f50b5e25ef46a7c90a9c8ff",
  "unchangedSourceBlobs": {
    "PhotoSessionCoach.vue": "e488aa1ee353d20c5dbb0f89458fab7e3a433730",
    "wrong-question-learning-session.ts": "9ed95905c2eea5217db03df55dfbec917278c6f1",
    "photo-session-math.browser.integration.spec.mjs": "66aa9a4d37d1b1ab8d7f9338dae9a2459cde8ec9"
  },
  "sourceSha256": [
    {
      "path": "frontend/src/views/student/PhotoSessionCoach.vue",
      "sha256": "e7af238d977b0ebb4c5b8e6d5fd2e804589c18a5aea534bbcb1ba104fe7b760f"
    },
    {
      "path": "frontend/src/modules/wrong-question-learning-session.ts",
      "sha256": "b003278f219b5d5e06cbd8f54ebdae2899215358d31b5fae183e9f723099feac"
    },
    {
      "path": "frontend/test/photo-session-math.browser.integration.spec.mjs",
      "sha256": "09c1a3c83d036fed73d4e0e1b261b65bc19bf0200724005503b53f34237c8691"
    }
  ],
  "failure": {
    "name": "拍题操作区位置统一 390 garden",
    "postImageRequests": 0,
    "pageErrorCount": 0,
    "visibleError": "本浏览器暂时无法保存重试记录，图片和文字仍保留，请释放存储空间后重试。",
    "pendingStorageWriteAttempted": false,
    "fileReaderError": "A requested file or directory could not be found at the time an operation was processed."
  },
  "rootCause": "file chooser accepts new URL(...).pathname as filesystem path; pathname retains URL percent escapes for spaces and Chinese workspace directory, so the selected browser File cannot be read",
  "privateCloneOnlyFix": "import { fileURLToPath } from node:url; fileURLToPath(new URL(fixtureRelativeUrl, import.meta.url))",
  "fixedCloneResult": {
    "tests": 1,
    "pass": 1,
    "fail": 0,
    "skip": 0,
    "durationMs": 1173.871708,
    "imagePostAndReflectionPostAssertionsPassed": true
  },
  "runtimeLogs": [
    {
      "path": ".runtime/photo-session-single-diagnostic.log",
      "sha256": "27be5c45dac4d622e2b955397ddf90bd151b7868460b3198c50034fe67f21aa2"
    },
    {
      "path": ".runtime/photo-session-single-storage-diagnostic.log",
      "sha256": "6550b845fe229082a74277047e006baf8d3e799b157441e396663ea3ad82cd9c"
    },
    {
      "path": ".runtime/photo-session-single-fixed-path-diagnostic.log",
      "sha256": "021e3e0205e56c29e414d822c9d5a5e85a1864a6ad1d76837ab9689f972615a8"
    }
  ],
  "notVerified": [
    "actual production upload path",
    "other nine layout permutations after path fix"
  ],
  "previewStopped": {
    "pid": 7406,
    "port": 5299
  }
}