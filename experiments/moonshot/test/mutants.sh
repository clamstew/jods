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
try "top-level key write misses its cell"     core.ts 's|if (c !== undefined) ((c.v = epoch), mark(c));|;|' "$core"
try "added key does not tell key listers"     core.ts 's|if (shape) ((this.v = epoch), mark(this));|;|' "$core"
try "written cell not noted for effects"      core.ts 's|if (effects.size > 0 \&\& edirty.length <= CAP) edirty.push(c);|;|' "$core"
try "computed never rechecks"                 core.ts 's|if (this.v === 0 \|\| stale(this.s)) {|if (this.v === 0) {|' "$core"
try "deleted key comes back in wrong place"   core.ts 's|if (!op.has) reorder(op);|;|' "$core"
try "second reader of a cell is forgotten"    core.ts 's|c.o = c.o === null \|\| c.o.gone ? s : MANY;|c.o = s;|' "$dom"
try "row does not wake"                       html.ts 's|if (b.dead \|\| b.rows\[this.i\] !== this \|\| !stale(this)) return;|return;|' "$dom"
try "list does not wake"                      html.ts 's|if (this.dead \|\| !this.node \|\| this.node.v === this.lv) return;|return;|' "$dom"
try "row index not kept"                      html.ts 's|        row.i = i;|        ;|' "$dom"
try "moved row not moved"                     html.ts 's|place(old\[os\].inst, parent, old\[oe\].inst.b.nextSibling);|;|' "$dom"
try "removed rows stay"                       html.ts 's|for (let i = os; i <= oe; i++) (old\[i\].gone = true), drop(old\[i\].inst);|;|' "$dom"
syn="node test/fuzz-sync.ts 3000 60"
try "sync: older write wins"                  sync.ts 's|const gt = (a: Clock, b: Clock) => a\[0\] > b\[0\] \|\| (a\[0\] === b\[0\] \&\& a\[1\] > b\[1\]);|const gt = (a: Clock, b: Clock) => a[0] > b[0];|' "$syn"
try "sync: newer parent does not hide child"  sync.ts 's|if (kid \&\& gt(kid.c, op.c)) return;|;|' "$syn"
try "sync: newer child lost on replace"       sync.ts 's|collect(mine.k, mine.dead ? undefined : was, op.c, \[\], kept);|;|' "$syn"
try "sync: waiting value is not a copy"       sync.ts 's|k.reg.hold = { v: json(k.val) };|k.reg.hold = { v: k.val };|' "node test/fuzz-sync.ts 20000 70"
try "sync: sort key tied to the value"        sync.ts 's|if ((op.v === undefined \&\& !op.d) \|\| !gt(op.c, mine.c)) return;|if (!gt(op.c, mine.c)) return;|' "$syn"
try "sync: rows not put in key order"         sync.ts 's|if (!sorted) proxyAt(p).sort|if (false) proxyAt(p).sort|' "$syn"
try "sync: removed row not sent"              sync.ts 's|for (const \[id, kid\] of kids) if (!kid.dead \&\& !now.has(id)) del(\[...p, id\], kid);|;|' "$syn"
try "sync: moved row not sent"                sync.ts 's|out.push({ p: \[...p, id\], c, o });|;|' "$syn"
try "sync: delete forgets newer children"     sync.ts 's|if (!k.reg.dead \&\& k.val !== undefined) k.reg.hold|if (!op.d \&\& !k.reg.dead \&\& k.val !== undefined) k.reg.hold|' "$syn"
rm -rf "$tmp"
exit $missed
