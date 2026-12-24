#!/bin/bash
# One bundle per idea in $1/<idea>
cd "$(dirname "$0")/../.."
E=$(ls -d node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild | tail -1)
mkdir -p $1
cp src/html/index.ts $1/html-idea.ts
trap "cp $1/html-idea.ts src/html/index.ts" EXIT
for i in base a1 a2 c d k dk e ek r; do
  sed "s/^const IDEA = .*//; s/IDEA === \"\([a-z0-9]*\)\"/(\"$i\" === \"\1\")/g; s/IDEA !== \"\([a-z0-9]*\)\"/(\"$i\" !== \"\1\")/g" $1/html-idea.ts > src/html/index.ts
  $E index=src/index.ts element=src/element/index.ts html=src/html/index.ts history=src/history/index.ts batch=src/batch/index.ts persist-local=src/persist/local.ts edit=experiments/edit-form/edit.js draft=experiments/edit-form/draft.js \
   --bundle --splitting --format=esm --minify --outdir="$1/$i" --alias:jods=./src/index.ts "--define:process.env.IDEA=\"$i\"" '--define:process.env.NODE_ENV="production"' --log-level=error
  $E src/html/index.ts --bundle --format=esm --minify "--define:process.env.IDEA=\"$i\"" '--define:process.env.NODE_ENV="production"' | gzip -9 | wc -c | sed "s/^/$i html gz /"
done
for f in edit draft; do $E experiments/edit-form/$f.js --bundle --format=esm --minify --external:jods | gzip -9 | wc -c | sed "s/^/$f gz /"; done
