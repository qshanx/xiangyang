{
  "purpose": "reproducible focused code evidence; not live production acceptance",
  "parentCommit": "0e0877dde4bae48a46b115c355482634dbdddb82",
  "sourceFilesSha256": {
    "backend/src/blockify/blockify.service.ts": "c14d85ecf0ae24cd5652e8df2d95bb7a130e0a0178a3ef9c68c2b51a9ff6d416",
    "backend/src/knowledge-admin/document-version-artifact-compiler.ts": "3664685da04d3199ec0544db6c62a27f90d64444febb49c866a27c727b614bba",
    "backend/src/knowledge-admin/grade9-math-structured-manifest.ts": "dd35e532a031de3c11d512b10cce48cd2a7300039f2cf66c705e147076cf92ac",
    "backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts": "b5df6679b789cf2f5c8453299b290f4ffecf9d65552107b0a5d6af930da813a5",
    "backend/src/knowledge-admin/verified-textbook-import.service.ts": "122cea31dfda6648f696bf91b17a034f433121f18d6e2e6e1406439c3ff29720",
    "backend/test/blockify-page-source.spec.ts": "ecf20a45f809c74b63a298ceeaf20ecf5f233e705c020d569c2f1691e201be80",
    "backend/test/document-version-artifact-compiler.spec.ts": "99aa4273bafb9ab0456f82eb8c7597d4a2664d4daeb5c313afeaa8f9153235e2",
    "backend/test/grade9-math-structured-manifest.spec.ts": "2412e84237c2a8e11e7b81976f47e52172bb2b723467e7a08f8f45dab731436c",
    "backend/test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts": "57d29cfb02ac65c8bd134ef75717cef30b455a3cba9402e7ba7b0aa4cd214d82",
    "backend/test/verified-textbook-import.service.spec.ts": "a57cfa1d0fe8a0b26543ce58e6257c3a27004472cac3c4b448b433fd85f54cec",
    "frontend/src/views/admin/TextbookKnowledgeReview.vue": "fb5cb60349434ecb1faf414c47a6a89cc15de1e87a14fe5937de65ca04272032",
    "frontend/test/grade9-textbook-review.browser.integration.spec.mjs": "d412e78a723d72e6c6ebe41ed608bdcf1e577ffef18cf0d3ed3fd5423d68a090",
    "frontend/test/photo-session-math.browser.integration.spec.mjs": "9f4bcdd93f34e6a20fd15033c306ca729b9cb093a14ed4053dc815927a710f59"
  },
  "executionCommands": {
    "targeted": "cd backend && node --test --require ts-node/register test/blockify-page-source.spec.ts test/document-version-artifact-compiler.spec.ts test/grade9-math-structured-manifest.spec.ts test/verified-textbook-import.service.spec.ts",
    "postgres": "isolated grade9_regression DB; node --test --require ts-node/register test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts",
    "vue": "cd frontend; CHROME_EXECUTABLE_PATH=<installed Chrome>; GRADE9_TEXTBOOK_UI_EVIDENCE=<private>/vue-structured.json GRADE9_TEXTBOOK_UI_SCREENSHOTS=<private>/screenshots node --test test/grade9-textbook-review.browser.integration.spec.mjs"
  },
  "timingLimit": "PG output predates the final contributor and singular-key sanitizer edits; exact final revision will be tested by the subsequent partial CI. Its synchronizer/helper/test files are unchanged since this PG execution.",
  "checks": {
    "targeted": {
      "pass": 48,
      "fail": 0,
      "skip": 0
    },
    "postgres": {
      "pass": 1,
      "fail": 0,
      "skip": 0
    },
    "vue": {
      "pass": 1,
      "fail": 0,
      "skip": 0
    }
  },
  "failedAttempts": [
    "vue-structured.tap.txt.md is retained: initial wrong cwd produced Vite 404; corrected frontend cwd passed.",
    "eaab6166 backend CI had one real JSONB-key-order failure; 0e0877dd fixed it.",
    "0e0877dd formal review rejected downgrade, contributors, ambiguous UI and unreadable evidence; this revision addresses those findings."
  ],
  "artifactSha256": {
    "ci-r3-failure.md": "c1c8eb88879da57ebc2fff17235da00f17f1e6032ffb4582d8ee2801601272de",
    "vue-structured-cwd-fixed.tap.txt.md": "6052676b7ba994abed91e6626e0a16d787cc2d7f09bb17c7c0c60bf8ba745626",
    "vue-structured.json.md": "4e38877551125eb73dbf1bceb5e60a8871dc25b4554ce9419fcfdd04cd3d4057",
    "README.md": "484e2d2c89f5f6e0e6b2aa3b5dbb816ba4bfd5cbd270486dc1216640683284b1",
    "private-compile-redacted.json.md": "54dc412de6a869d9e4d4012fdc8fd90985b020279850bdaaafce29ec6430898a",
    "photo-path-sandbox-failure.txt.md": "f192c3486e955981d6f1b002f927e19235714eb5a0e48ac618b9a34db749b36a",
    "vue-structured.tap.txt.md": "97e540ffc77ae7497cf459eaa3f707aaae5c5cb43dca46f09d5e8892c550020e",
    "photo-path-diagnosis.json.md": "78db4e185cf8043aafae8c4f050a71c210574b9e6c315cd2170fdc7a22a343ba",
    "photo-path-focused.tap.txt.md": "516c60a58487ba01add32f76b81502ff62a1d03214bee31f5bbd40864ef412d9",
    "complete-private-compile.json.md": "a5be953f0f8ec4b0398bb3b05ef6224097ac9def3304da73f3063873cbe6430f",
    "targeted.tap.txt.md": "5156b98c30e73dc4ee4c671e253f2d663be87d7935ef1dea725e392e7807c9d4",
    "postgres-sync.tap.txt.md": "c283b004aa84a331569221a99d485b05d7ec3eaa4991b02a0b57b492449416f2"
  },
  "additionalFocusedPhotoPathCommand": "bash .runtime/grade9-photo-path-focused-check.sh; node --test --test-name-pattern=拍题操作区位置统一 test/photo-session-math.browser.integration.spec.mjs",
  "finalPrivateManifestSha256": "e4746dcfea5cf261f35e300573bf7040fbab76ecafe9105e4e37aecfb15aebe0"
}
