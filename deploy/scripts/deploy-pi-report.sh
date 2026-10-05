#!/usr/bin/env bash
# Called by the fixed domestic release entrypoint, never a generic remote shell.
set -Eeuo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
[[ "$root" == /data/xiangyang-source && "${PI_REPORT_RELEASE_ENTRY:-}" == domestic ]] || { echo 'Use the domestic release entrypoint' >&2; exit 2; }
action=${1:?}; release=${2:?}; backup=${3:?}
[[ "$release" =~ ^/data/xiangyang-releases/[a-f0-9]{40}$ && "$backup" == /data/xiangyang-backups/* ]] || exit 2
runtime=/data/xiangyang-pi-report
export PI_REPORT_PROJECT=xiangyang-pi-production PI_REPORT_VOLUME_PREFIX=xiangyang_pi_production PI_REPORT_DEPLOYMENT=pi-report-production
export PI_REPORT_DOCKER_GID=$(stat -c '%g' /var/run/docker.sock)
compose="$release/deploy/pi-report/compose.yml"
stop_tasks() {
  local ids
  ids=$(docker ps -aq --filter label=xiangyang.pi.deployment=pi-report-production)
  while IFS= read -r id; do [[ -z "$id" ]] || docker rm -f "$id" >/dev/null; done <<< "$ids"
  [[ -z "$(docker ps -aq --filter label=xiangyang.pi.deployment=pi-report-production)" ]]
}
case "$action" in
  start)
    install -d -m 700 "$runtime" "$backup/pi"
    docker build -f "$release/services/pi-report/Dockerfile" -t "xiangyang/pi-report:$(basename "$release")" "$release"
    export PI_REPORT_IMAGE=$(docker image inspect "xiangyang/pi-report:$(basename "$release")" --format '{{.Id}}')
    if [[ -s "$runtime/image-id" ]]; then
      cp -a "$runtime/image-id" "$runtime/compose.yml" "$backup/pi/"
      touch "$backup/pi/changed"
      PI_REPORT_IMAGE=$(cat "$runtime/image-id") docker compose -f "$runtime/compose.yml" stop service
      stop_tasks
      PI_REPORT_IMAGE=$(cat "$runtime/image-id") docker compose -f "$runtime/compose.yml" down
    fi
    # Mark mutation before initialization so parent rollback also handles partial failures.
    touch "$backup/pi/changed"
    for volume in jobs state callers launcher model; do docker volume create "${PI_REPORT_VOLUME_PREFIX}_$volume" >/dev/null; done
    # Preserve execution state and previous dedicated config while the scheduler is stopped.
    docker run --rm --network none --user 0:0 --entrypoint tar -v "$backup/pi:/backup" \
      -v "${PI_REPORT_VOLUME_PREFIX}_state:/state:ro" -v "${PI_REPORT_VOLUME_PREFIX}_callers:/callers:ro" -v "${PI_REPORT_VOLUME_PREFIX}_model:/model:ro" \
      "$PI_REPORT_IMAGE" -czf /backup/execution-backup.tgz -C / state callers model
    touch "$backup/pi/backup-complete"
    node "$root/deploy/scripts/configure-pi-report.cjs" "$release/backend" /data/xiangyang/backend/.env "$runtime/next"
    touch "$backup/pi/config-mutating"
    docker run --rm --network none --user 0:0 --entrypoint node \
      -v "$runtime/next:/input:ro" -v "${PI_REPORT_VOLUME_PREFIX}_model:/model" -v "${PI_REPORT_VOLUME_PREFIX}_callers:/callers" \
      -v "${PI_REPORT_VOLUME_PREFIX}_jobs:/jobs" -v "${PI_REPORT_VOLUME_PREFIX}_state:/state" -v "${PI_REPORT_VOLUME_PREFIX}_launcher:/launcher" \
      -e "PI_REPORT_IMAGE=$PI_REPORT_IMAGE" "$PI_REPORT_IMAGE" -e 'const f=require("fs");for(const d of ["jobs","state","launcher","model","callers"]){f.chownSync("/"+d,1000,1000);f.chmodSync("/"+d,0o700)}for(const [s,d] of [["model.json","model/model.json"],["callers.json","callers/callers.json"]]){f.copyFileSync("/input/"+s,"/"+d);f.chownSync("/"+d,1000,1000);f.chmodSync("/"+d,0o600)}const m=JSON.parse(f.readFileSync("/input/model.json"));f.writeFileSync("/callers/runtime.json",JSON.stringify({model:m.model,endpoint:m.endpoint,image:process.env.PI_REPORT_IMAGE,protocol:1}),{mode:0o600});f.chownSync("/callers/runtime.json",1000,1000)'
    cp "$compose" "$runtime/compose.yml"
    printf '%s\n' "$PI_REPORT_IMAGE" > "$runtime/image-id"
    docker compose -f "$compose" up -d
    for attempt in {1..30}; do
      if [[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3020/v1/report-jobs || true)" == 401 ]]; then
        node "$root/deploy/scripts/verify-pi-report.cjs" "$release/backend" /data/xiangyang/backend/.env "$backup/pi/acceptance"
        docker run --rm --network none --read-only --tmpfs /tmp:rw,nosuid,size=64m --entrypoint officecli "$PI_REPORT_IMAGE" --version
        timeout 60 docker run --rm --user 0:0 --cap-drop ALL --security-opt no-new-privileges:true --network none --read-only --tmpfs /tmp:rw,nosuid,size=64m -v "$backup/pi/acceptance.docx:/input/report.docx:ro" --entrypoint officecli "$PI_REPORT_IMAGE" view /input/report.docx text > "$backup/pi/office-read.txt"
        exit 0
      fi
      sleep 2
    done
    echo 'Pi API did not become ready' >&2; exit 1 ;;
  rollback)
    [[ -f "$backup/pi/changed" ]] || exit 0
    export PI_REPORT_IMAGE=$(cat "$runtime/image-id" 2>/dev/null || docker image inspect "xiangyang/pi-report:$(basename "$release")" --format '{{.Id}}')
    docker compose -f "$compose" stop service || true
    stop_tasks
    docker compose -f "$compose" down
    if [[ -f "$backup/pi/image-id" ]]; then
      # Restore previous credentials, but never rewind execution state or business data.
      if [[ -f "$backup/pi/config-mutating" ]]; then
      [[ -f "$backup/pi/backup-complete" ]] || { echo "Pi credential backup incomplete" >&2; exit 1; }
      docker run --rm --network none --user 0:0 --entrypoint tar -v "$backup/pi:/backup:ro" \
        -v "${PI_REPORT_VOLUME_PREFIX}_callers:/callers" -v "${PI_REPORT_VOLUME_PREFIX}_model:/model" \
        "$PI_REPORT_IMAGE" -xzf /backup/execution-backup.tgz -C / callers model
      fi
      cp "$backup/pi/image-id" "$backup/pi/compose.yml" "$runtime/"
      export PI_REPORT_IMAGE=$(cat "$runtime/image-id")
      docker compose -f "$runtime/compose.yml" up -d
    else
      rm -f "$runtime/image-id" "$runtime/compose.yml"
    fi ;;
  *) exit 2 ;;
esac
