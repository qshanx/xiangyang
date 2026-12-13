#!/usr/bin/env bash
# --verify checks an existing successful, clean HEAD; never runs tests or publishes.
set -euo pipefail
cd "$(dirname "$0")/.."
unset LOCAL_CI_PR
unset CODEX_APP_RUNTIME_GIT_PATH
if [[ "${1:-}" == --pr ]]; then
  if [[ "$#" != 4 || ! "$2" =~ ^[1-9][0-9]*$ || ( "$3" != --check && "$3" != --check-browser-file ) ]]; then
    echo '用法：bash scripts/local-ci.sh --pr PR编号 --check 组件 或 --check-browser-file 文件' >&2
    exit 2
  fi
  export LOCAL_CI_PR="$2"
  shift 2
fi
desktop_only=false
if [[ "${1:-}" == --desktop-only ]]; then
  desktop_only=true
  shift
  export LOCAL_CI_DESKTOP_ONLY=1
elif [[ "${1:-}" != --verify ]]; then
  unset LOCAL_CI_DESKTOP_ONLY
fi
# Hooks export repository-local Git variables. Tests create other repositories;
# let Git discover each command's repository from cwd instead of the caller hook.
for key in $(git rev-parse --local-env-vars); do unset "$key"; done
state=.runtime/local-ci
mkdir -p "$state"
clean() { [[ -z "$(git status --porcelain --untracked-files=normal)" ]]; }
sha=$(git rev-parse HEAD)
verify_proof() {
  if [[ "${LOCAL_CI_SERIALIZED:-}" == "$PPID" ]]; then
    node scripts/local-ci-coverage.mjs verify
  else
    LOCAL_CI_SCOPE=config LOCAL_CI_COMPONENTS=config node scripts/local-ci-serial.mjs bash scripts/local-ci.sh --verify
  fi
}
if [[ "${1:-}" == --restore-proof && "$#" == 1 ]]; then
  clean || { echo '工作区有未提交改动，不能恢复证明。' >&2; exit 1; }
  if [[ "${LOCAL_CI_SERIALIZED:-}" != "$PPID" ]]; then
    if [[ "$desktop_only" == true ]]; then LOCAL_CI_SCOPE=config LOCAL_CI_COMPONENTS=config exec node scripts/local-ci-serial.mjs bash scripts/local-ci.sh --desktop-only --restore-proof; fi
    LOCAL_CI_SCOPE=config LOCAL_CI_COMPONENTS=config exec node scripts/local-ci-serial.mjs bash scripts/local-ci.sh --restore-proof
  fi
  node scripts/local-ci-coverage.mjs restore
  exit
fi
if [[ "${1:-}" == --verify ]]; then
  clean || { echo 'CI 证明无效：请先提交或整理工作区改动。' >&2; exit 1; }
  [[ -f "$state/success" && "$(cat "$state/success")" == "$sha $(node --version)" ]] || { echo '该提交没有本地 CI 通过记录，请运行 bash scripts/local-ci.sh。' >&2; exit 1; }
  verify_proof
  exit 0
fi
build_only=false
prepared_build=false
if [[ "${1:-}" == --build ]]; then
  if [[ "$#" == 3 && "$2" == backend && "$3" == --prepared ]]; then prepared_build=true
  elif [[ "$#" != 2 || ( "$2" != backend && "$2" != frontend ) ]]; then echo '用法: bash scripts/local-ci.sh --build backend|frontend [后端 staging 可用 --prepared]' >&2; exit 2
  fi
  build_only=true
fi
diagnostic=false
browser_file=
if [[ "${1:-}" == --check-browser-file && "$#" == 2 ]]; then
  [[ "$2" =~ ^frontend/test/[a-zA-Z0-9][a-zA-Z0-9._-]*\.mjs$ && -f "$2" ]] || { echo '无效的浏览器测试文件。' >&2; exit 2; }
  if [[ "${LOCAL_CI_SERIALIZED:-}" != "$PPID" ]]; then
    node scripts/run-core-learning-tests.mjs browser --validate-browser-file "$2" || exit 2
  fi
  browser_file="$2"
  diagnostic=true
elif [[ "${1:-}" == --check && "$#" == 2 ]]; then
  case "$2" in docs|config|frontend|backend|ocr|gateway|coach-prompts|read-aloud|backend-textbook|backend-student-learning|backend-learning-report|frontend-student-learning|frontend-wrongbook|frontend-photo-study|frontend-wrong-coach|frontend-question-card|frontend-course-navigation|browser-postgres|desktop-browser-postgres|photo-desktop-postgres|coach-agent|pr-entry|ci-queue|release-cache|release-flow|desktop-smoke|tree-reuse|learning-report|backend-db-selection) diagnostic=true ;;
    *) echo '未知诊断范围。' >&2; exit 2 ;;
  esac
elif [[ "$#" == 4 && "${1:-}" == --partial && "$3" == --reason && -n "${4//[[:space:]]/}" ]]; then
  # Standing authorization for ordinary changes; scope and reason are recorded.
  [[ "$2" =~ ^(config|frontend|backend|ocr|gateway|coach-prompts|read-aloud|backend-textbook|backend-student-learning|backend-learning-report|frontend-student-learning|frontend-wrongbook|frontend-photo-study|frontend-wrong-coach|frontend-question-card|frontend-course-navigation)(,(config|frontend|backend|ocr|gateway|coach-prompts|read-aloud|backend-textbook|backend-student-learning|backend-learning-report|frontend-student-learning|frontend-wrongbook|frontend-photo-study|frontend-wrong-coach|frontend-question-card|frontend-course-navigation))*$ ]] || { echo '无效的部分 CI 组件列表。' >&2; exit 2; }
elif [[ "$#" == 3 && "${1:-}" == --full && "$2" == --reason && -n "${3//[[:space:]]/}" ]]; then
  : # Explicit, recorded exception to automatic component selection.
elif [[ "$build_only" == false && "$#" != 0 && !( "$#" == 1 && "$1" == --plan ) ]]; then
  echo '用法: bash scripts/local-ci.sh [--build backend|frontend|--verify|--restore-proof|--plan|--full --reason 原因|--partial 组件列表 --reason 授权原因|--check 组件]；业务细组见 node scripts/local-ci-modules.mjs --components' >&2
  exit 2
fi
# A verified clean commit needs no second test run. --full explicitly forces a rerun.
# Recover only an existing same-SHA shared proof; failed validation falls back to CI.
if [[ "$#" == 0 && "${LOCAL_CI_SERIALIZED:-}" != "$PPID" && "${LOCAL_CI_RELEASE_RECHECK:-}" != 1 ]] && clean && [[ ! -f "$state/success" && -f "$(git rev-parse --git-common-dir)/local-ci-proofs/$sha.json" ]]; then
  if [[ "$desktop_only" == true ]]; then restore_args=(--desktop-only --restore-proof); else restore_args=(--restore-proof); fi
  if bash scripts/local-ci.sh "${restore_args[@]}" >/dev/null 2>&1; then
    echo "恢复当前提交的 CI 通过记录：${sha}（原始日志以原工作区为准）"
    exit 0
  fi
fi
if [[ "$#" == 0 && "${LOCAL_CI_RELEASE_RECHECK:-}" != 1 ]] && clean && [[ -f "$state/success" && "$(cat "$state/success")" == "$sha $(node --version)" ]] && verify_proof; then
  echo "复用当前提交的 CI 通过记录：$sha"
  exit 0
fi
if [[ "$build_only" == true ]]; then
  plan="{\"scope\":\"$2\",\"components\":[\"$2\"],\"base\":\"HEAD\",\"reason\":\"仅构建，不执行测试或签发发布证明\"}"
elif [[ -n "$browser_file" ]]; then
  plan=$(node -e 'console.log(JSON.stringify({scope:"browser-file",components:["browser-file"],base:"HEAD",file:process.argv[1],reason:"单文件诊断，不签发发布证明"}))' "$browser_file")
elif [[ "$diagnostic" == true ]]; then
  plan="{\"scope\":\"$2\",\"components\":[\"$2\"],\"base\":\"HEAD\",\"reason\":\"组件诊断，不签发发布证明\"}"
elif [[ "${1:-}" == --partial ]]; then
  required=$(node scripts/local-ci-plan.mjs)
  plan=$(printf '%s' "$required" | node scripts/local-ci-coverage.mjs select "$2" "$4")
elif [[ "${1:-}" == --full ]]; then
  plan=$(node -e 'console.log(JSON.stringify({scope:"full",components:["full"],base:null,reason:process.argv[1]}))' "$3")
else
  plan=$(node scripts/local-ci-plan.mjs)
fi
if [[ "${1:-}" == --plan ]]; then echo "$plan"; exit 0; fi
if [[ "$desktop_only" == true ]]; then
  [[ "$#" == 0 ]] || { echo '桌面发布检查仅支持 --desktop-only 自动规划。' >&2; exit 2; }
  plan=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s);if(p.scope!=="partial")process.exit(2);if(p.components.some(c=>c==="frontend"||c.startsWith("frontend-"))&&!p.components.some(c=>c==="backend"||c==="backend-student-learning"))p.components.unshift("backend-student-learning");p.desktopOnly=true;p.reason="桌面发布检查；手机视口未执行";console.log(JSON.stringify(p))})') || { echo '桌面模式只允许部分检查。' >&2; exit 2; }
fi
if ! printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{const p=JSON.parse(s);if(p.blocked){console.error(p.reason);process.exit(2)}})'; then
  exit 2
fi
export LOCAL_CI_SCOPE=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(JSON.parse(s).scope))')
export LOCAL_CI_COMPONENTS=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{const p=JSON.parse(s);console.log((p.components || [p.scope]).join(","))})')
if [[ "${LOCAL_CI_SERIALIZED:-}" != "$PPID" ]]; then
  if [[ "$desktop_only" == true ]]; then exec node scripts/local-ci-serial.mjs bash scripts/local-ci.sh --desktop-only "$@"; fi
  exec node scripts/local-ci-serial.mjs bash scripts/local-ci.sh "$@"
fi
mkdir "$state/lock" 2>/dev/null || { echo '已有本地 CI 在运行；异常退出后请检查 .runtime/local-ci/lock。' >&2; exit 1; }
trap 'result=$?; rmdir "$state/lock"; exit "$result"' EXIT
if [[ "$build_only" == true ]]; then
  source scripts/local-ci-env.sh
  # Keep tests/proofs separate from the fast local build path.
  if [[ "$prepared_build" == false ]]; then
    node scripts/local-ci-install.mjs "$2"
    if [[ "$2" == backend ]]; then
      DATABASE_URL='postgresql://codex@127.0.0.1:1/local_ci_unavailable' npm --prefix backend run prisma:generate
      shasum -a 256 backend/prisma/schema.prisma backend/node_modules/.prisma/client/schema.prisma > "$state/prisma-build-inputs"
    fi
  else
    node scripts/local-ci-install.mjs backend --verify
    [[ -f "$state/prisma-build-inputs" ]] && shasum -a 256 -c "$state/prisma-build-inputs" >/dev/null 2>&1 || { echo 'Prisma Client 需要更新；请停止 staging 后运行 --build backend。' >&2; exit 1; }
  fi
  node scripts/local-ci-build.mjs "$2" "${LOCAL_CI_BUILD_CACHE_ROOT:-$PWD/.runtime/build-cache}"
  echo "仅构建完成：$2/dist；未运行测试或签发发布证明。"
  exit 0
fi
needs_chrome=false
# Normalize the same environment used by checks before considering merge reuse.
source scripts/local-ci-env.sh
export CI=true NODE_ENV=test LOCAL_CI_STRICT=1
unset PHOTO_AGENT_DESKTOP_ONLY PHOTO_STUDY_REAL_BROWSER
unset LOCAL_CI_TEST_FILES LOCAL_CI_BUSINESS_MODULE LOCAL_CI_MODULE_COMPONENTS LOCAL_CI_CHANGED_FILES LOCAL_CI_REUSE_BROWSER_FILE LOCAL_CI_DIAGNOSTIC_FILE_REUSE
for key in $(node -e 'for(const k of Object.keys(process.env)) if(k.endsWith("DATABASE_URL")) console.log(k)'); do unset "$key"; done
export DATABASE_URL='postgresql://codex@127.0.0.1:1/local_ci_unavailable'
if [[ "$#" == 0 && -z "${LOCAL_CI_RELEASE_BASE:-}" ]] && clean && node scripts/local-ci-tree-reuse.mjs promote; then
  exit 0
fi
retry_failed=false
retry_mode="$(node --input-type=module -e 'import {retryMode} from "./scripts/local-ci-proof.mjs"; console.log(retryMode())')" || retry_mode=forced
if [[ "$retry_mode" != none ]]; then retry_failed=true; fi
if [[ "$diagnostic" == false ]]; then
  node scripts/local-ci-proof.mjs revoke
  rm -f "$state/success" "$state/scope" "$state/coverage.json"
fi
was_clean=false
clean && was_clean=true
report="$state/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$report"
printf '%s\n' "$plan" > "$report/plan.json"
# Register this run before a stage can exit early. The release wrapper reads it after exit.
if [[ -n "${LOCAL_CI_TERMINAL_POINTER:-}" ]]; then
  printf '%s\n' "$report/summary.txt" > "$LOCAL_CI_TERMINAL_POINTER" || true
fi
# Nested diagnostics have their own reports and must not replace the release receipt.
unset LOCAL_CI_TERMINAL_POINTER
echo "检查范围：${LOCAL_CI_SCOPE}；计划：$report/plan.json"
failed=0
photo_study_checked=false
photo_study_passed=false
backend_browser_prepared=false
frontend_browser_prepared=false
frontend_modules_checked=false
export LOCAL_CI_REPORT="$report" LOCAL_CI_FORCE_RUN=0
if [[ "$diagnostic" == true || "${1:-}" == --full || "$retry_failed" == true || "${LOCAL_CI_RELEASE_RECHECK:-}" == 1 ]]; then export LOCAL_CI_FORCE_RUN=1; fi
# A local retry of a scoped release may still have valid proofs for individual stages.
export LOCAL_CI_REUSE_PASSED_BUSINESS=0
if [[ "$retry_mode" == partial && -n "${LOCAL_CI_RELEASE_BASE:-}" && "$LOCAL_CI_SCOPE" == partial && "$diagnostic" == false && "${LOCAL_CI_RELEASE_RECHECK:-}" != 1 ]]; then
  export LOCAL_CI_REUSE_PASSED_BUSINESS=1
fi
# A focused diagnostic still runs the group, but can reuse an identical successful file.
if [[ "${1:-}" == --check && "$retry_failed" == false ]]; then export LOCAL_CI_DIAGNOSTIC_FILE_REUSE=1; fi
step() {
  local label="$1"; shift
  local started=$SECONDS
  echo "▶ ${label}（日志：$report/$label.log）"
  "$@" > "$report/$label.log" 2>&1 &
  local step_pid=$!
  (
    timer_pid=''
    trap '[[ -z "$timer_pid" ]] || kill "$timer_pid" 2>/dev/null || true; exit 0' TERM
    while true; do
      sleep 15 &
      timer_pid=$!
      wait "$timer_pid" || exit 0
      kill -0 "$step_pid" 2>/dev/null || exit 0
      local progress
      progress=$(grep -E '^(ok|not ok) [0-9]+ - ' "$report/$label.log" | tail -n 1 || true)
      if [[ -n "$progress" ]]; then
        echo "… ${label} 仍在运行：${progress}"
      else
        echo "… ${label} 仍在运行"
      fi
    done
  ) &
  local heartbeat_pid=$!
  if wait "$step_pid"; then
    kill "$heartbeat_pid" 2>/dev/null || true
    wait "$heartbeat_pid" 2>/dev/null || true
    echo "PASS $label ($((SECONDS - started))s)" | tee -a "$report/summary.txt"
    return 0
  else
    kill "$heartbeat_pid" 2>/dev/null || true
    wait "$heartbeat_pid" 2>/dev/null || true
    echo "FAIL $label ($((SECONDS - started))s)" | tee -a "$report/summary.txt"
    tail -15 "$report/$label.log"
    failed=1
    if [[ "$diagnostic" == true ]]; then exit 1; fi
    return 1
  fi
}
config_group=
if [[ "$retry_failed" == false && "$LOCAL_CI_SCOPE" == partial && "$LOCAL_CI_COMPONENTS" == config ]]; then
  config_group=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(JSON.parse(s).configGroup||""))')
fi
needs_loopback=false
case ",$LOCAL_CI_COMPONENTS," in
  *,backend,*|*,backend-*,*|*,frontend,*|*,frontend-*,*|*,browser-file,*|*,*-postgres,*|*,desktop-smoke,*|*,coach-agent,*|*,learning-report,*|*,read-aloud,*|*,gateway,*|*,ocr,*|*,release-flow,*|*,full,*)
    needs_loopback=true ;;
  *,config,*)
    case "$config_group" in review|staging) ;; *) needs_loopback=true ;; esac ;;
esac
if [[ "$needs_loopback" == true ]]; then
  step loopback-preflight node -e '
    const server = require("node:net").createServer()
    server.once("error", error => {
      console.error(`本地 CI 无法监听 127.0.0.1 的随机端口（${error.code ?? error.message}）。`)
      if (error.code === "EPERM" || error.code === "EACCES") {
        console.error("请在 Codex 中为原 CI 命令申请单次允许本机端口监听的执行权限，或在已配置向阳 CI 的本机终端重跑原命令。")
      }
      process.exitCode = 1
    })
    server.listen(0, "127.0.0.1", () => server.close())
  ' || exit 1
fi

reuse_before=
reuse_kind=backend
if [[ "$diagnostic" == false ]]; then
  step repository-safety bash scripts/repository-safety-check.sh || true
fi
frontend_installed=false
install_package() {
  if [[ "$1" == frontend && "$frontend_installed" == true ]]; then return 0; fi
  step "install-${1//\//-}" node scripts/local-ci-install.mjs "$1" || exit 1
  if [[ "$1" == frontend ]]; then frontend_installed=true; fi
}
if [[ "$needs_chrome" == true ]]; then
  install_package frontend
  step chrome-startup node scripts/local-ci-chrome-startup.mjs || exit 1
fi
backend_test_dependencies() {
  # The offline eval exercises the real frontend card parser, which imports
  # markdown-it. A backend-only checkout still needs its locked dependencies.
  if [[ -f backend/test/wrongbook-eval-runner.spec.ts ]] && node -e 'const selected = process.env.LOCAL_CI_TEST_FILES; process.exit(!selected || JSON.parse(selected).includes("test/wrongbook-eval-runner.spec.ts") ? 0 : 1)'; then
    install_package frontend
  fi
}
photo_study_checks() {
  if [[ "$photo_study_checked" == true ]]; then [[ "$photo_study_passed" == true ]]; return; fi
  photo_study_checked=true
  if step photo-study-migration bash backend/scripts/test-photo-study-postgres.sh; then photo_study_passed=true; return 0; fi
  return 1
}
backend_checks() {
  install_package backend
  backend_test_dependencies
  step prisma npm --prefix backend run prisma:generate || exit 1
  photo_study_checks || true
  # This spec reads the CI entry itself. Recheck it even on a business cache hit.
  step backend-ci-gate bash -c 'cd backend && node --test --require ts-node/register test/production-ci-gate.spec.ts' || return 1
  step backend node scripts/local-ci-stage-cache.mjs backend -- bash backend/scripts/test-with-isolated-postgres.sh --ci || true
  step test-center-postgres bash backend/scripts/test-test-center-postgres.sh || true
  step rag-tests npm --prefix backend run test:rag-quality || true
  step rag-cases bash -c 'cd backend && npm run rag:quality -- --cases test/fixtures/textbook-rag-quality-cases.json' || true
  if step backend-build node scripts/local-ci-build.mjs backend; then backend_browser_prepared=true; fi
}
frontend_checks() {
  install_package frontend
  step frontend node scripts/local-ci-stage-cache.mjs frontend -- npm --prefix frontend run test:ci || true
  if step frontend-build node scripts/local-ci-build.mjs frontend; then frontend_browser_prepared=true; else return 1; fi
}
release_flow_checks() {
  local result=0
  step release-flow node --test scripts/test/local-ci-tree-reuse.spec.mjs scripts/test/local-ci-proof.spec.mjs scripts/test/core-learning-runner.spec.mjs scripts/test/local-ci-modules.spec.mjs scripts/local-ci-contract.test.mjs scripts/test/local-ci-plan.spec.mjs scripts/test/local-ci-coverage.spec.mjs scripts/test/local-ci-pre-push.spec.mjs scripts/test/local-ci-verified-pr.spec.mjs scripts/test/local-ci-serial.spec.mjs scripts/test/local-ci-build.spec.mjs scripts/test/local-ci-release-artifact.spec.mjs scripts/test/release-deps-cache.spec.mjs scripts/test/local-ci-release-batch.spec.mjs || result=1
  step release-shell bash -c 'for file in .githooks/pre-push scripts/verified-pr.sh scripts/local-ci.sh scripts/local-ci-env.sh scripts/prepare-release-ci.sh scripts/publish-local-ci.sh scripts/local-release.sh deploy/scripts/deploy-domestic.sh; do bash -n "$file" || exit; done' || result=1
  step release-rag node --test deploy/scripts/rag-release-maintenance.spec.cjs || result=1
  return "$result"
}
configuration_checks() {
  local result=0
  if [[ "$retry_failed" == false && "$LOCAL_CI_SCOPE" != full ]] && printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.exit(JSON.parse(s).releaseFlow===true?0:1))'; then
    if [[ "$diagnostic" == false && "$was_clean" == true && "$LOCAL_CI_SCOPE" == partial && "$LOCAL_CI_COMPONENTS" == config ]]; then
      reuse_kind=config
      reuse_before=$(node scripts/local-ci-tree-reuse.mjs fingerprint config 2>/dev/null || true)
    fi
    release_flow_checks
    return "$?"
  fi
  if [[ -n "$config_group" ]]; then
    case "$config_group" in
      review) step config-review node --test scripts/test/pr-agent-review.spec.mjs scripts/test/pr-agent-review-runtime.spec.mjs scripts/test/pr-review-hook.spec.mjs || result=1 ;;
      textbook) install_package backend; step config-textbook node --test scripts/test/textbook-deployment-verify.spec.mjs scripts/test/textbook-upload.spec.mjs scripts/test/import-verified-textbook-from-source-bundle.spec.mjs || result=1; step configuration-postgres bash scripts/local-ci-config.sh --postgres || result=1 ;;
      staging) step config-staging node --test scripts/test/local-staging.spec.mjs scripts/test/local-staging-snapshot.spec.mjs scripts/test/local-staging-lease.spec.mjs scripts/test/local-staging-provenance.spec.mjs || result=1 ;;
      *) echo '未知配置测试组' >&2; return 1 ;;
    esac
    return "$result"
  fi
  install_package backend
  step configuration node scripts/local-ci-stage-cache.mjs configuration -- bash scripts/local-ci-config.sh || result=1
  step configuration-archive bash scripts/local-ci-config.sh --archive || result=1
  step configuration-postgres bash scripts/local-ci-config.sh --postgres || result=1
  return "$result"
}
module_checks() {
  local component="$1" owner="${1%%-*}" selection
  export LOCAL_CI_CHANGED_FILES=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.stringify(JSON.parse(s).files||[])))')
  if [[ "$component" == backend-learning-report ]]; then
    install_package backend
    step prisma npm --prefix backend run prisma:generate || return 1
    step report-unit bash -c 'cd backend && node --test --require ts-node/register test/student-report-tool.spec.ts test/learning-report-generator.spec.ts' || true
    step report-postgres bash backend/scripts/test-learning-report-postgres.sh || true
    step backend-build node scripts/local-ci-build.mjs backend || true
    return 0
  fi
  if [[ "$owner" == frontend ]]; then
    if [[ "$frontend_modules_checked" == true ]]; then return 0; fi
    frontend_modules_checked=true
    LOCAL_CI_MODULE_COMPONENTS=$(node --input-type=module -e 'import {moduleComponents,normalizeComponents} from "./scripts/local-ci-modules.mjs"; console.log(JSON.stringify(normalizeComponents(process.env.LOCAL_CI_COMPONENTS.split(",").filter(c=>c.startsWith("frontend-")&&moduleComponents.includes(c)))))') || exit 1
    export LOCAL_CI_MODULE_COMPONENTS
    selection=$(node --input-type=module -e 'import {moduleTests} from "./scripts/local-ci-modules.mjs"; const components=JSON.parse(process.env.LOCAL_CI_MODULE_COMPONENTS); if(!components.length) throw Error("缺少前端模块范围"); console.log(JSON.stringify([...new Set(components.flatMap(c=>moduleTests(c)))].sort()))') || exit 1
    printf '%s\n' "$LOCAL_CI_MODULE_COMPONENTS" > "$report/frontend-modules.json"
    component=frontend-student-learning
  else
    selection=$(node scripts/local-ci-modules.mjs "$component") || exit 1
  fi
  export LOCAL_CI_TEST_FILES="$selection" LOCAL_CI_BUSINESS_MODULE="${component#*-}"
  printf '%s\n' "$selection" > "$report/$component-tests.json"
  install_package "$owner"
  if [[ "$owner" == backend ]]; then
    backend_test_dependencies
    step prisma npm --prefix backend run prisma:generate || exit 1
    if [[ "$diagnostic" == false && "$was_clean" == true && "$LOCAL_CI_SCOPE" == partial && "$LOCAL_CI_COMPONENTS" == backend-student-learning ]]; then
      reuse_before=$(node scripts/local-ci-tree-reuse.mjs fingerprint 2>/dev/null || true)
    fi
    if [[ "$component" == backend-student-learning ]]; then
      if photo_study_checks && [[ -z "${PHOTO_STUDY_TEST_DATABASE_URL:-}" ]]; then
        remaining=$(node scripts/local-ci-backend-selection.mjs) || exit 1
        printf '%s\n' "$remaining" > "$report/$component-remaining-tests.json"
        LOCAL_CI_TEST_FILES="$remaining" step "$component" bash backend/scripts/test-with-isolated-postgres.sh --ci || true
      else
        step "$component" bash backend/scripts/test-with-isolated-postgres.sh --ci || true
      fi
    else
      step "$component" bash backend/scripts/test-with-isolated-postgres.sh --ci || true
    fi
    if step backend-build node scripts/local-ci-build.mjs backend && [[ "$component" == backend-student-learning ]]; then backend_browser_prepared=true; fi
  else
    step "$component" node scripts/local-ci-stage-cache.mjs frontend-student-learning -- npm --prefix frontend run test:ci || true
    if step frontend-build node scripts/local-ci-build.mjs frontend; then
      frontend_browser_prepared=true
      step student-learning-browser node scripts/local-ci-stage-cache.mjs student-learning-browser -- bash scripts/run-core-learning-browser.sh browser || true
    fi
  fi
  unset LOCAL_CI_TEST_FILES LOCAL_CI_BUSINESS_MODULE LOCAL_CI_MODULE_COMPONENTS LOCAL_CI_CHANGED_FILES
}
read_aloud_checks() {
  install_package backend
  step prisma npm --prefix backend run prisma:generate || exit 1
  step read-aloud-tests bash -c 'cd backend && node --test --test-concurrency=1 --require ts-node/register test/read-aloud-audio-store.spec.ts test/student-read-aloud.service.spec.ts test/student-wrongbook-read-aloud.spec.ts test/student-read-aloud-http.spec.ts test/chat-completion-port.spec.ts test/coach-image-recognition.spec.ts' || true
  step backend-build node scripts/local-ci-build.mjs backend || true
}
case "$LOCAL_CI_SCOPE" in
  docs)
    base=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(JSON.parse(s).base))')
    step whitespace git diff --check "$base" || true
    ;;
  config)
    configuration_checks || true
    ;;
  pr-entry)
    step pr-entry node --test scripts/test/local-ci-pre-push.spec.mjs scripts/test/local-ci-verified-pr.spec.mjs || true
    ;;
  ci-queue)
    step ci-queue node --test scripts/test/local-ci-serial.spec.mjs || true
    ;;
  tree-reuse)
    step tree-reuse node --test scripts/test/local-ci-tree-reuse.spec.mjs scripts/test/local-ci-proof.spec.mjs || true
    ;;
  backend-db-selection)
    install_package backend
    step prisma npm --prefix backend run prisma:generate || exit 1
    LOCAL_CI_TEST_FILES='["test/wrong-question-book-http-adapter.spec.ts"]' step backend-db-without-textbook bash backend/scripts/test-with-isolated-postgres.sh --ci || true
    LOCAL_CI_TEST_FILES='["test/learning-evidence-ask.spec.ts"]' step backend-db-with-textbook bash backend/scripts/test-with-isolated-postgres.sh --ci || true
    ;;
  learning-report)
    install_package backend
    step prisma npm --prefix backend run prisma:generate || exit 1
    step learning-report bash -c 'cd backend && node --test --require ts-node/register test/student-report-tool.spec.ts test/learning-report-generator.spec.ts' || true
    step report-postgres bash backend/scripts/test-learning-report-postgres.sh || true
    step staging-entry node --test scripts/test/local-staging.spec.mjs || true
    ;;
  release-cache)
    step release-cache node --test scripts/test/local-ci-build.spec.mjs scripts/test/local-ci-release-artifact.spec.mjs || true
    ;;
  release-flow)
    release_flow_checks || true
    ;;
  browser-file)
    install_package frontend
    if step frontend-build node scripts/local-ci-build.mjs frontend; then
      step browser-file node scripts/local-ci-stage-cache.mjs browser-file -- bash scripts/run-core-learning-browser.sh browser-file "$browser_file" || true
    fi
    ;;
  desktop-smoke)
    install_package frontend
    step desktop-unit node --experimental-strip-types --test frontend/test/install-shortcut.spec.mjs || true
    if step frontend-build node scripts/local-ci-build.mjs frontend; then
      step desktop-browser bash scripts/run-core-learning-browser.sh desktop-smoke || true
    fi
    ;;
  frontend)
    if frontend_checks; then step browser node scripts/local-ci-stage-cache.mjs browser -- bash scripts/run-core-learning-browser.sh browser || true; fi
    ;;
  coach-prompts)
    install_package backend
    step prisma npm --prefix backend run prisma:generate || exit 1
    step coach-prompt-tests bash -c 'cd backend && node --test --require ts-node/register test/llm-stream-empty-response.spec.ts test/wrong-question-learning-map-ai.spec.ts' || true
    step backend-build node scripts/local-ci-build.mjs backend || true
    ;;
  read-aloud) read_aloud_checks ;;
  backend-textbook|backend-student-learning|backend-learning-report|frontend-student-learning|frontend-wrongbook|frontend-photo-study|frontend-wrong-coach|frontend-question-card|frontend-course-navigation) module_checks "$LOCAL_CI_SCOPE" ;;
  backend) backend_checks ;;
  browser-postgres)
    install_package backend
    install_package frontend
    step prisma npm --prefix backend run prisma:generate
    step backend-build npm --prefix backend run build
    step frontend-build npm --prefix frontend run build
    step core-learning-browser-postgres bash scripts/run-core-learning-ci.sh --prepared-browser-postgres
    ;;
  photo-desktop-postgres)
    install_package backend
    install_package frontend
    step prisma npm --prefix backend run prisma:generate
    step backend-build npm --prefix backend run build
    step frontend-build npm --prefix frontend run build
    step photo-desktop-postgres bash scripts/run-core-learning-ci.sh --prepared-photo-desktop-postgres
    ;;
  desktop-browser-postgres)
    install_package backend
    install_package frontend
    step prisma npm --prefix backend run prisma:generate
    step backend-build npm --prefix backend run build
    step frontend-build npm --prefix frontend run build
    step core-learning-desktop-postgres bash scripts/run-core-learning-ci.sh --prepared-desktop-browser-postgres
    ;;
  coach-agent)
    install_package backend
    install_package frontend
    step prisma npm --prefix backend run prisma:generate
    export LOCAL_CI_TEST_FILES='["test/coach-agent-runner.spec.ts","test/coach-agent-ui-contract.spec.ts","test/coach-agent-owner.spec.ts","test/coach-agent.postgres.integration.spec.ts","test/coach-answer-binding.spec.ts"]'
    step coach-agent-backend bash backend/scripts/test-with-isolated-postgres.sh --ci
    export LOCAL_CI_TEST_FILES='["test/coach-agent-ui.spec.mjs"]'
    step coach-agent-frontend npm --prefix frontend run test:ci
    unset LOCAL_CI_TEST_FILES
    step backend-build npm --prefix backend run build
    step frontend-build npm --prefix frontend run build
    step core-learning-browser-postgres bash scripts/run-core-learning-ci.sh --prepared-browser-postgres
    ;;
  ocr) install_package ocr-service; step ocr npm --prefix ocr-service test || true ;;
  gateway) step gateway npm --prefix ai-gateway test || true ;;
  partial)
    IFS=',' read -r -a components <<< "$LOCAL_CI_COMPONENTS"
    for component in "${components[@]}"; do
      case "$component" in
        frontend-browser-files)
          install_package frontend
          if step frontend-build node scripts/local-ci-build.mjs frontend; then
            mapfile_file="$report/browser-files.txt"
            printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s);if(!Array.isArray(p.browserFiles)||!p.browserFiles.length)process.exit(2);for(const f of p.browserFiles)console.log(f)})' > "$mapfile_file" || exit 1
            index=0
            while IFS= read -r file; do
              step "browser-file-$index" node scripts/local-ci-stage-cache.mjs browser-file -- bash scripts/run-core-learning-browser.sh browser-file "$file" || true
              index=$((index + 1))
            done < "$mapfile_file"
          fi
          ;;
        config) configuration_checks || true ;;
        frontend) if frontend_checks; then step browser node scripts/local-ci-stage-cache.mjs browser -- bash scripts/run-core-learning-browser.sh browser || true; fi ;;
        coach-prompts)
          install_package backend
          step prisma npm --prefix backend run prisma:generate || exit 1
          step coach-prompt-tests bash -c 'cd backend && node --test --require ts-node/register test/llm-stream-empty-response.spec.ts test/wrong-question-learning-map-ai.spec.ts' || true
          step backend-build node scripts/local-ci-build.mjs backend || true
          ;;
        read-aloud) read_aloud_checks ;;
        backend-textbook|backend-student-learning|backend-learning-report|frontend-student-learning|frontend-wrongbook|frontend-photo-study|frontend-wrong-coach|frontend-question-card|frontend-course-navigation) module_checks "$component" ;;
  backend) backend_checks ;;
        ocr) install_package ocr-service; step ocr npm --prefix ocr-service test || true ;;
        gateway) step gateway npm --prefix ai-gateway test || true ;;
        *) echo "未知部分检查范围，拒绝执行" >&2; exit 1 ;;
      esac
    done
    if [[ "$backend_browser_prepared" == true && "$frontend_browser_prepared" == true ]]; then
      if [[ "$desktop_only" == true ]]; then
        step core-learning-desktop-postgres bash scripts/run-core-learning-ci.sh --prepared-desktop-browser-postgres || true
      else
        step core-learning-browser-postgres bash scripts/run-core-learning-ci.sh --prepared-browser-postgres || true
      fi
    fi
    ;;
  full)
    backend_checks
    configuration_checks || true
    if frontend_checks; then step core-learning bash scripts/run-core-learning-ci.sh --prepared || true; fi
    install_package ocr-service
    step ocr npm --prefix ocr-service test || true
    step gateway npm --prefix ai-gateway test || true
    ;;
  *) echo "未知检查范围，拒绝执行" >&2; exit 1 ;;
esac
if [[ "$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(JSON.parse(s).reviewedScopeException || ""))')" == 'Issue #905 / PR #911: approved exact-diff partial CI' ]]; then
  base=$(printf '%s' "$plan" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(JSON.parse(s).base))')
  step whitespace git diff --check "$base" || true
  photo_study_checks || true
fi
cat "$report/summary.txt"
[[ "$failed" == 0 ]] || { echo "CI 失败，禁止推送。报告：$report"; exit 1; }
if [[ "$diagnostic" == true ]]; then
  echo "组件诊断通过：${LOCAL_CI_SCOPE}；未签发发布证明。报告：$report"
  exit 0
fi
if [[ "$was_clean" == true ]] && clean && [[ "$(git rev-parse HEAD)" == "$sha" ]]; then
  if [[ -n "$reuse_before" ]]; then
    reuse_after=$(node scripts/local-ci-tree-reuse.mjs fingerprint "$reuse_kind" 2>/dev/null || true)
    if [[ "$reuse_after" == "$reuse_before" ]]; then export LOCAL_CI_TREE_REUSE_CONTEXT="$reuse_before"; fi
  fi
  node scripts/local-ci-coverage.mjs record "$report/plan.json"
  printf '%s\n' "$LOCAL_CI_SCOPE" > "$state/scope"
  printf '%s %s\n' "$sha" "$(node --version)" > "$state/success"
  echo "CI 通过：${sha}。可推送后登记本地 CI 状态。"
else
  echo '检查通过，但工作区有未提交改动或测试期间发生变化；未签发提交通过记录。提交后再运行入口；输入未变化的有效配置/前端阶段可复用。'
fi
