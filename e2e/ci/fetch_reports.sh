#!/usr/bin/env bash
# Restores the published test reports from the newest "e2e-reports" artifact, so each
# deployment keeps the history of earlier runs. Needs GH_TOKEN and GITHUB_REPOSITORY.
# Usage: e2e/ci/fetch_reports.sh <dest-dir>
set -uo pipefail
dest="$1"
mkdir -p "$dest"
id=$(gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=e2e-reports&per_page=5" \
  --jq '[.artifacts[] | select(.expired == false)][0].id // empty' 2>/dev/null)
if [ -z "$id" ]; then
  echo "No earlier test reports found."
  exit 0
fi
tmp=$(mktemp)
if gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$tmp" && unzip -q -o "$tmp" -d "$dest"; then
  echo "Restored earlier test reports from artifact $id."
else
  echo "Could not restore earlier test reports; starting fresh."
fi
rm -f "$tmp"
exit 0
