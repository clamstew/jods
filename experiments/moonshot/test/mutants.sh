#!/bin/sh
# Checks that the random tests can fail: breaks the source in known ways,
# one at a time, in a scratch copy, and expects a test to notice.
# Usage: sh test/mutants.sh <scratch dir>
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=${1:?scratch dir}/mutants
missed=0
try() { # name, file, sed expression, test command
  rm -rf "$tmp"; mkdir -p "$tmp"; cp -r "$here/src" "$here/test" "$tmp/"
  ln -s "$here/../../node_modules" "$tmp/node_modules" 2>/dev/null
  before=$(cksum < "$tmp/src/$2")
  sed -i "$3" "$tmp/src/$2"
  if [ "$before" = "$(cksum < "$tmp/src/$2")" ]; then echo "NO CHANGE  $1"; missed=1; return; fi
  if (cd "$tmp" && eval "$4" >/dev/null 2>&1); then echo "MISSED     $1"; missed=1; else echo "caught     $1"; fi
}
core="node test/fuzz-core.ts 60 100"
dom="node test/fuzz-dom.ts 60 60"
try "write does not raise the version"        core.ts 's|    this.v = ++epoch;|    ++epoch;|' "$core"
try "list write does not raise the version"   core.ts 's|  n.touch("length", true);|  ++epoch;|' "$core"
try "failed batch keeps its writes"           core.ts 's|for (let i = log.length - 1; i >= mark; i--) unwrite(log\[i\]);|;|' "$core"
try "failed batch wakes readers"              core.ts 's|    this.v = pv;|    this.v = ++epoch;|' "$core"
try "list write makes no record"              core.ts 's|log.push({ node: n, at, del, ins: ins.slice(), origin, pv: n.v });|;|' "$core"
try "top-level key write misses its cell"     core.ts 's|if (c !== undefined) c.v = epoch;|;|' "$core"
try "added key does not tell key listers"     core.ts 's|if (shape) this.v = epoch;|;|' "$core"
try "computed never rechecks"                 core.ts 's|if (this.v === 0 \|\| stale(this.s)) {|if (this.v === 0) {|' "$core"
try "deleted key comes back in wrong place"   core.ts 's|if (!op.has) reorder(op);|;|' "$core"
try "second reader of a cell is forgotten"    core.ts 's|c.o = c.o === null \|\| c.o.gone ? s : MANY;|c.o = s;|' "$dom"
try "row does not wake"                       html.ts 's|if (b.dead \|\| b.rows\[this.i\] !== this \|\| !stale(this)) return;|return;|' "$dom"
try "list does not wake"                      html.ts 's|if (this.dead \|\| !this.node \|\| this.node.v === this.lv) return;|return;|' "$dom"
try "row index not kept"                      html.ts 's|        row.i = i;|        ;|' "$dom"
try "moved row not moved"                     html.ts 's|place(old\[os\].inst, parent, old\[oe\].inst.b.nextSibling);|;|' "$dom"
try "removed rows stay"                       html.ts 's|for (let i = os; i <= oe; i++) (old\[i\].gone = true), drop(old\[i\].inst);|;|' "$dom"
rm -rf "$tmp"
exit $missed
