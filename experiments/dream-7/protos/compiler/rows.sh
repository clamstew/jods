#!/bin/bash
# rows.sh <rounds> <variant>...: the table with 1,000 rows, on a copy
P=$(cd "$(dirname "$0")" && pwd); export JODS_MAIN=$P/../../main; R=$1; shift
for v in "$@"; do
  S=$(mktemp -d /tmp/yard-compiler/snap-XXXX); mkdir -p $S/variants; cp -r $P/plugin $P/lib $P/apps $S/; cp -r $P/variants/$v $S/variants/
  echo "== $v"; node $P/../../yard/yard.mjs $S/variants/$v rows $R 2>&1 | grep -vi warn | tail -14; cp $S/variants/$v/result-*.json $P/variants/$v/; rm -rf $S
done
