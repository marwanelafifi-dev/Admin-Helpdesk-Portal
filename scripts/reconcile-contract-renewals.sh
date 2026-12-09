#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

run=(docker compose run --rm --no-deps --user node
  --volume "$PWD/scripts/reconcile-contract-renewals.cjs:/app/scripts/reconcile-contract-renewals.cjs:ro"
  --entrypoint node app scripts/reconcile-contract-renewals.cjs)
apply=false
if [[ ${1:-} == --apply ]]; then apply=true; shift; fi
for arg in "$@"; do
  [[ $arg != --apply ]] || { echo "Put --apply first to run maintenance." >&2; exit 2; }
done
if [[ $apply == false ]]; then
  exec "${run[@]}" "$@"
fi
# Revalidate all selections after the server releases the store.
"${run[@]}" "$@"
docker compose stop app
trap 'docker compose start app' EXIT
"${run[@]}" --apply "$@"
