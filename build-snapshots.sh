#!/usr/bin/env sh

# Builds a frozen copy of the documentation for each snapshot tag into a sub-folder of the main build output.
#
# A snapshot is a git tag named `snapshot/<name>` (e.g. `snapshot/2026.1`) that points to the commit holding that
# version of the documentation; it is served from `/<name>/` (e.g. https://pendel.co.za/2026.1/).
#
# Run this AFTER the main build, since `vitepress build` empties the output folder.
#
# Usage:
#   ./build-snapshots.sh                 # every `snapshot/*` tag
#   ./build-snapshots.sh 2026.1=ec415fb  # explicit <name>=<ref> pairs (e.g. to try a commit before tagging it)

set -e

root=$(pwd)
dist="$root/docs/.vitepress/dist"
work="$root/.snapshots"
site="https://pendel.co.za"

if [ ! -d "$dist" ]; then
  echo "The main build output '$dist' does not exist; run 'npm run docs:build' first." >&2
  exit 1
fi

# node on Windows needs a drive path (D:/...) rather than a Git Bash path (/d/...)
native_path() {
  (cd "$1" && (pwd -W 2>/dev/null || pwd))
}

if [ $# -eq 0 ]; then
  set -- $(git tag --list 'snapshot/*' | sed 's#^snapshot/\(.*\)$#\1=snapshot/\1#')
fi

if [ $# -eq 0 ]; then
  echo "No 'snapshot/*' tags found; nothing to build."
  exit 0
fi

# all the snapshot names, since the version menu of a snapshot may link to other snapshots
snapshots=$({ git tag --list 'snapshot/*' | sed 's#^snapshot/##'; for pair in "$@"; do echo "${pair%%=*}"; done; } | sort -u)

# `target` stops the snapshot's own client-side router from handling the link (it would stay within the snapshot)
banner='<div style="position:fixed;bottom:12px;right:12px;z-index:100;padding:8px 14px;border-radius:8px;background:#b45309;color:#fff;font:500 14px/1.4 sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3)">Documentation for version __NAME__ &mdash; <a href="/" target="_self" style="color:#fff;text-decoration:underline">view the latest version</a></div>'

mkdir -p "$work"

for pair in "$@"; do
  name=${pair%%=*}
  ref=${pair#*=}
  dir="$work/$name"
  out="$dist/$name"

  echo "Building snapshot '$name' from '$ref' into '/$name/'..."

  git worktree remove --force "$dir" 2>/dev/null || true
  rm -rf "$dir" "$out"
  git worktree add --detach "$dir" "$ref"

  mkdir -p "$out"
  out_native=$(native_path "$out")

  (
    cd "$dir"
    npm ci --no-audit --no-fund
    # MSYS_NO_PATHCONV stops Git Bash on Windows from turning "/<name>/" into a file path
    MSYS_NO_PATHCONV=1 npx vitepress build docs --base "/$name/" --outDir "$out_native"
  )

  # mark every page as an older version (outside the Vue app element, so hydration is unaffected)
  # ('&' is escaped as it means "the matched text" in a sed replacement)
  snippet=$(printf '%s' "$banner" | sed -e "s/__NAME__/$name/" -e 's/&/\\&/g')
  find "$out" -name '*.html' -exec sed -i "s|<body>|<body>$snippet|" {} +

  # older versions linked to their predecessors in separate repositories (https://shuttle.github.io/pendel-<name>/);
  # point those links at the snapshots instead, so that the repositories can be retired
  find "$out" \( -name '*.html' -o -name '*.js' \) -exec sed -i "s|https://shuttle.github.io/pendel-\([A-Za-z0-9.-]*\)/|$site/\1/|g" {} +

  # vitepress adds the base to links to other snapshots (`/<name>/2026.1/`), so make them absolute; this includes the site
  # data, which is used once the page has loaded
  for other in $snapshots; do
    if [ "$other" != "$name" ]; then
      find "$out" \( -name '*.html' -o -name '*.js' \) -exec sed -i "s|\"\(/$name\)*/$other/|\"$site/$other/|g" {} +
    fi
  done

  git worktree remove --force "$dir"
done

rmdir "$work" 2>/dev/null || true
git worktree prune
