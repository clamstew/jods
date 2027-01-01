# bash experiments/seven/random/all.sh [seconds] [width] [lines]: everything here, four processes at once
cd "$(dirname "$0")" && node bundle.mjs || exit 1
out=$(mktemp -d)
for m in calm clocks refuse storm; do (node network.mjs ${1:-10} $m > $out/$m 2>&1) & done; wait
for m in one own same mark; do (node shared-undo.mjs $((${1:-10} / 2)) $m > $out/$m 2>&1) & done; wait
for m in small live both; do (node saving.mjs $((${1:-10} / 2)) $m > $out/saving-$m 2>&1) & done; wait
echo "== a reload shows the same"; node reload.mjs ${DIST:-$PWD/../../../dist} $((${1:-10} * 50)) ${FROM:-1} | tail -6 | cut -c1-${2:-700}
echo "== a card is open in two tabs"; node open-row.mjs ${DIST:-$PWD/../../../dist} ${1:-10} ${FROM:-1} | tail -3 | cut -c1-${2:-700}
(node by-hand.mjs > $out/by-hand 2>&1) & (node connection.mjs > $out/connection 2>&1) & (node histories.mjs ${1:-10} > $out/histories 2>&1) & wait
(node components.mjs ${1:-10} > $out/components 2>&1) & (node components.mjs ${1:-10} react > $out/react 2>&1) & wait
for m in calm clocks refuse storm; do echo "== connection, $m"; cut -c1-${2:-1500} $out/$m | head -${3:-30}; done
for m in one own same mark; do echo "== undo of several people, $m"; tail -9 $out/$m | cut -c1-${2:-700}; done
for m in small live both; do echo "== tabs one after the other, $m"; tail -9 $out/saving-$m | cut -c1-${2:-700}; done
for m in by-hand connection; do echo "== $m"; grep -v "^ok" $out/$m | head -${3:-30}; done
echo "== several history() at once"; cut -c1-${2:-700} $out/histories | tail -9
for m in components react; do echo "== $m"; cut -c1-${2:-700} $out/$m | tail -9; done
# The same once more with a memory of only 2 deletions instead of 999: see forget() in src/live/changes.ts
export FORGET=2; node bundle.mjs || exit 1
for m in calm clocks refuse storm; do (node network.mjs $((${1:-10} / 2)) $m > $out/$m 2>&1) & done; wait
for m in one own same mark; do (node shared-undo.mjs $((${1:-10} / 4 + 1)) $m > $out/$m 2>&1) & done; wait
for m in calm clocks refuse storm one own same mark; do echo "== remembers only 2 deletions: $m"; tail -9 $out/$m | cut -c1-${2:-700}; done
unset FORGET; node bundle.mjs; rm -r "$out"
