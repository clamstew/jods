#!/usr/bin/env bash
# Publish step for changesets/action (see .github/workflows/release.yml).
#
# Why not `pnpm release` / `changeset publish` as-is?
# @changesets/cli 3.2.0 chooses the publish tool from the repository, not from
# how it was invoked. jods is a single package, so @manypkg reports tool
# "root"; changesets then asks package-manager-detector, which finds pnpm from
# pnpm-lock.yaml (and from "packageManager": "pnpm@10.11.0"). It therefore
# runs `pnpm publish`. pnpm 10.11.0 packs a tarball and shells out to
# `npm publish`, but rewrites PATH so that dirname(process.execPath) -- the
# Node install's own bin dir -- comes before the normal PATH. Node 22.24.0
# ships npm 10.9.9 there, which has no OIDC trusted-publishing support, so the
# workflow's `npm install -g npm@11` does not reach that `npm publish`, and it
# fails with ENEEDAUTH.
#
# Fix: for the duration of `changeset publish` only, hide the two pnpm markers
# (pnpm-lock.yaml and the packageManager field) so changesets selects npm and
# runs `npm publish` directly. `npm` then resolves from PATH, where the
# workflow put npm 11. Both files are restored on exit. Nothing is committed;
# the published tarball only contains dist/ ("files": ["dist"]).
# pnpm stays the package manager for install/build/test, and `prepublishOnly`
# (`pnpm run build`) still runs under `npm publish`.
set -euo pipefail

backup_dir="$(mktemp -d)"
cp package.json "$backup_dir/package.json"
if [ -f pnpm-lock.yaml ]; then
  cp pnpm-lock.yaml "$backup_dir/pnpm-lock.yaml"
fi

restore() {
  cp "$backup_dir/package.json" package.json
  if [ -f "$backup_dir/pnpm-lock.yaml" ]; then
    cp "$backup_dir/pnpm-lock.yaml" pnpm-lock.yaml
  fi
  rm -rf "$backup_dir"
}
trap restore EXIT

rm -f pnpm-lock.yaml
node -e 'const fs = require("fs"); const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")); delete pkg.packageManager; fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");'

echo "Publishing with: $(command -v npm) (npm $(npm --version), node $(node --version))"
./node_modules/.bin/changeset publish

# changesets/action@v1 pushes the tag and makes the GitHub release only when it
# reads "New tag:" in this output. @changesets/cli 3 creates the tag on this
# machine but no longer prints that line, so releases got no tag (#356).
tag="v$(node -p 'require("./package.json").version')"
if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
  if [ -z "$(git ls-remote --tags origin "refs/tags/$tag")" ]; then
    echo "New tag: $tag"
  fi
elif [ -z "$(git ls-remote --tags origin "refs/tags/$tag")" ]; then
  echo "::warning::There is no Git tag $tag, here or on GitHub (#356)"
fi
