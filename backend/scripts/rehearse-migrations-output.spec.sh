#!/usr/bin/env bash
set -euo pipefail
script=$(cd "$(dirname "$0")" && pwd)/rehearse-migrations.sh
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
mkdir "$root/success" "$root/empty"
printf 'PASS: prior run\n' > "$root/success/result.txt"
printf 'prior receipts\n' > "$root/success/applied-sha256.txt"
cp -R "$root/success" "$root/expected"
for directory in "$root/success" "$root/empty"; do
  status=0
  PRISMA_BIN="$root/unavailable/prisma" bash "$script" "$directory" > "$root/retry.log" 2>&1 || status=$?
  [[ "$status" == 2 ]]
  grep -F 'Output directory must not already exist' "$root/retry.log" >/dev/null
done
diff -r "$root/expected" "$root/success"
# A fresh failed run gets its own directory and cannot inherit an earlier PASS.
if PRISMA_BIN="$root/unavailable/prisma" bash "$script" "$root/fresh" > "$root/fresh.log" 2>&1; then exit 1; fi
[[ -d "$root/fresh" && ! -e "$root/fresh/result.txt" ]]
diff -r "$root/expected" "$root/success"
printf 'PASS: existing evidence untouched; existing empty directory rejected; fresh failure isolated.\n'
