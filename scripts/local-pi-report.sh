#!/usr/bin/env bash
# Component mode is invoked only by local-staging.sh PI_REPORT_ONLY=1.
set -Eeuo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
[[ "${PI_REPORT_ONLY:-0}" == 1 ]] || { echo 'Use PI_REPORT_ONLY=1 bash scripts/local-staging.sh' >&2; exit 1; }
runtime="$root/.local-staging/pi-report"
compose="$root/deploy/pi-report/compose.yml"
case "${1:-status}" in
  start)
    [[ -s "$runtime/model.json" && -s "$runtime/callers.json" ]] || { echo 'Missing private Pi model/caller configuration' >&2; exit 1; }
    docker build -f "$root/services/pi-report/Dockerfile" -t xiangyang/pi-report:local "$root"
    export PI_REPORT_IMAGE=$(docker image inspect xiangyang/pi-report:local --format '{{.Id}}')
    if [[ -s "$runtime/image-id" ]]; then bash "$0" stop; fi
    for volume in jobs state callers launcher model; do docker volume create "xiangyang_pi_local_$volume" >/dev/null; done
    # Initializer has no network and copies only the two dedicated secret files.
    docker run --rm --network none --user 0:0 --entrypoint node \
      -v "$runtime:/input:ro" -v xiangyang_pi_local_model:/model -v xiangyang_pi_local_callers:/callers \
      -v xiangyang_pi_local_jobs:/jobs -v xiangyang_pi_local_state:/state -v xiangyang_pi_local_launcher:/launcher \
      -e "PI_REPORT_IMAGE=$PI_REPORT_IMAGE" "$PI_REPORT_IMAGE" -e 'const f=require("fs");for(const d of ["jobs","state","launcher","model","callers"]){f.chownSync("/"+d,1000,1000);f.chmodSync("/"+d,0o700)}for(const [s,d] of [["model.json","model/model.json"],["callers.json","callers/callers.json"]]){f.copyFileSync("/input/"+s,"/"+d);f.chownSync("/"+d,1000,1000);f.chmodSync("/"+d,0o600)}const m=JSON.parse(f.readFileSync("/input/model.json"));f.writeFileSync("/callers/runtime.json",JSON.stringify({model:m.model,endpoint:m.endpoint,image:process.env.PI_REPORT_IMAGE,protocol:1}),{mode:0o600});f.chownSync("/callers/runtime.json",1000,1000)'
    printf '%s\n' "$PI_REPORT_IMAGE" > "$runtime/image-id"
    docker compose -f "$compose" up -d
    ;;
  status|stop)
    [[ -s "$runtime/image-id" ]] || { echo 'Pi local service not initialized'; exit 0; }
    export PI_REPORT_IMAGE=$(cat "$runtime/image-id")
    if [[ "$1" == status ]]; then docker compose -f "$compose" ps; else
      docker compose -f "$compose" stop service
      ids=$(docker ps -aq --filter label=xiangyang.pi.deployment=pi-report-local)
      if [[ -n "$ids" ]]; then
        while IFS= read -r id; do docker rm -f "$id" >/dev/null; done <<< "$ids"
      fi
      [[ -z "$(docker ps -aq --filter label=xiangyang.pi.deployment=pi-report-local)" ]] || { echo 'Task cleanup failed' >&2; exit 1; }
      docker compose -f "$compose" down
    fi
    ;;
  sync) echo 'Pi uses immutable request snapshots; configure private model/callers then start.' ;;
  *) echo 'Usage: PI_REPORT_ONLY=1 bash scripts/local-staging.sh start|status|stop|sync' >&2; exit 2 ;;
esac
