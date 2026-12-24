// The same list of rows in blocks of 32 in a tree, so one step copies 3 small blocks and not 10,000 places. Only `set` and `get`.
const B = 32;
export const list = (rows) => { let level = rows, depth = 0; do { const up = []; for (let i = 0; i < level.length; i += B) up.push(level.slice(i, i + B)); level = up; depth++; } while (level.length > 1); return { n: level[0], depth, length: rows.length }; };
export const get = (l, i) => { let n = l.n; for (let d = l.depth - 1; d >= 0; d--) n = n[Math.floor(i / B ** d) % B]; return n; };
export const set = (l, i, v) => { const go = (n, d) => { const c = [...n], k = Math.floor(i / B ** d) % B; c[k] = d ? go(n[k], d - 1) : v; return c; }; return { ...l, n: go(l.n, l.depth - 1) }; };
