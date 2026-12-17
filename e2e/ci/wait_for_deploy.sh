#!/usr/bin/env bash
# Waits until the live site serves this commit's build (Pages can take a minute to switch).
# Usage: e2e/ci/wait_for_deploy.sh <site-url> <sha>
set -u
url="${1%/}/version.txt"
for i in $(seq 1 60); do
  got=$(curl -fsS -H 'Cache-Control: no-cache' "$url?t=$(date +%s)" 2>/dev/null | tr -d '[:space:]')
  if [ "$got" = "$2" ]; then echo "Live site serves $2."; exit 0; fi
  echo "Waiting for the new build to go live (have '${got:-nothing}')..."
  sleep 10
done
echo "The site did not switch to $2 within 10 minutes."
exit 1
