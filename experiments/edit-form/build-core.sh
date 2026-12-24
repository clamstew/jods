#!/bin/bash
# bash build-core.sh <out>: the edit form on the small core, for cases.cjs. base: claude/moon-rowfn, ek: with both changes
cd "$(dirname "$0")/../.." && root=$PWD && out=$1 && mkdir -p "$out"
E=$(ls -d node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild | tail -1)
cat > src/.h.ts <<'X'
import { history as h } from "./record"; export const history = (s) => { const x = h(s); x.back ??= x.undo; return x; };
X
cp src/html/index.ts "$out/new.ts"; trap 'cp "$out/new.ts" src/html/index.ts; rm src/.h.ts' EXIT
for i in base ek; do
  [ $i = base ] && git show claude/moon-rowfn:src/html/index.ts > src/html/index.ts || cp "$out/new.ts" src/html/index.ts
  $E index=src/index.ts element=src/element/index.ts html=src/html/index.ts history=src/.h.ts batch=src/batch/index.ts persist-local=src/persist/local.ts edit=experiments/edit-form/edit.js draft=experiments/edit-form/draft.js \
   --bundle --splitting --format=esm --minify --outdir="$out/$i" --alias:jods=./src/index.ts '--define:process.env.NODE_ENV="production"' --log-level=error
done
