# bash experiments/seven/random/all.sh [seconds] [width] [lines]: everything here, four processes at once
cd "$(dirname "$0")" && node bundle.mjs || exit 1
out=$(mktemp -d)
for m in calm clocks refuse storm; do (node network.mjs ${1:-10} $m > $out/$m 2>&1) & done; wait
for m in one own same mark; do (node shared-undo.mjs $((${1:-10} / 2)) $m > $out/$m 2>&1) & done; wait
(node by-hand.mjs > $out/by-hand 2>&1) & (node connection.mjs > $out/connection 2>&1) & wait
for m in calm clocks refuse storm; do echo "== connection, $m"; cut -c1-${2:-1500} $out/$m | head -${3:-30}; done
for m in one own same mark; do echo "== undo of several people, $m"; tail -9 $out/$m | cut -c1-${2:-700}; done
for m in by-hand connection; do echo "== $m"; grep -v "^ok" $out/$m | head -${3:-30}; done
rm -r "$out"
