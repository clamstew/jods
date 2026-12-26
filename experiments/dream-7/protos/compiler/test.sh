#!/bin/bash
# test.sh <variant>...: the hidden tests, on a copy, so that work can go on
P=$(cd "$(dirname "$0")" && pwd); export JODS_MAIN=$P/../../main
for v in "$@"; do
  S=$(mktemp -d /tmp/yard-compiler/snap-XXXX); mkdir -p $S/variants; cp -r $P/plugin $P/lib $P/apps $S/; cp -r $P/variants/$v $S/variants/
  echo "== $v"; node $P/../../yard/yard.mjs $S/variants/$v apps 2>&1 | grep -E "tests|failed|console|ERROR|error" ; cp $S/variants/$v/result-*.json $P/variants/$v/; rm -rf $S
done
