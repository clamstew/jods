// The page of `components.mjs [seconds] react`
import { memo, startTransition, StrictMode, Suspense, use, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { store, computed } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";
let n = 1; const pick = (most) => (n = (n * 48271) % 2147483647) % most;
let app, other, runs = 0, ids = 0, heavy = 0; const slow = new Map();
const row = (d = 0) => ({ id: ++ids, t: pick(5), on: !pick(2), kids: d < 2 ? Array.from({ length: pick(3) }, () => row(d + 1)) : [] });
const find = (l, id) => { for (const r of l) { const is = r.id === id ? r : find(r.kids, id); if (is) return is; } };
/** Drawing takes time, so React pauses in the middle of a transition, and the app writes then */
const burn = () => { for (const end = performance.now() + heavy; performance.now() < end; ); };
/** A row that its parent does not draw again. It follows the row itself */
const Item = memo(({ id, depth }) => { runs++; burn(); const { t, on, kids } = useJods(app, (s) => find(s.rows, id) ?? find(s.more, id)) ?? {}; return <li className={on ? "on" : "off"}>{t} {kids?.length}{depth < 3 && kids?.map((k) => <Item key={k.id} id={k.id} depth={depth + 1} />)}</li>; });
/** One value, one that is made, and one of another store */
const Sum = memo(() => <b>{useJods(app, (s) => s.sum)} {useJods(app, (s) => s.rows.filter((r) => r.on).length)} {useJods(other, (s) => s.n)} {useJods(app, (s) => s.rows.map((r) => r.t).join() + other.n)}</b>);
/** Without memo, and with what is inside of a list read by the parent */
const Rows = ({ of }) => { const s = useJods(app); return <ul>{s[of].map((r) => <li key={r.id}>{r.t}{r.kids.map((k) => k.t + (k.on ? "!" : "")).join()}<Item id={r.id} depth={1} /></li>)}</ul>; };
/** Waits now and then, as for data */
const Late = () => { const { page } = useJods(app); if (!slow.has(page)) slow.set(page, new Promise((d) => setTimeout(d, pick(8)))); use(slow.get(page)); return <i>{page} {useJods(other).n}</i>; };
/** Its own state changes in a transition */
const Tabs = ({ at }) => { const [tab, set] = useState("rows"), [now, more] = useState(0), s = useJods(app); at.go = (t, slow) => (at.tab = t, slow ? startTransition(() => (set(t), more((x) => x + 1))) : set(t)); return <div>{s.title} {s.show ? <Rows of={tab} key={now} /> : <em>{s.picked?.t} {s.picked?.kids.map((k) => k.t).join()}</em>}{Array.from({ length: 6 }, (_, i) => <Slow key={i} now={now} />)}</div>; };
/** Gets a row and does not ask for it itself. When its parent draws again and nothing has changed, it does not draw */
const Card = memo(({ row }) => <li>{row.t}{row.on ? "+" : "-"}{row.kids.map((k) => k.t).join()}</li>);
/** An effect with a list that sets state: without end, if the list is a new one each time */
const Board = ({ at }) => { const [, more] = useState(0), [open, set] = useState([]), { rows } = useJods(app); at.more = (slow) => (slow ? startTransition(() => more((x) => x + 1)) : more((x) => x + 1)); useEffect(() => set(rows.filter((r) => r.on).map((r) => r.t)), [rows]); return <ol>{open.join()}{rows.map((r) => <Card key={r.id} row={r} />)}</ol>; };
const Slow = () => (burn(), null);
const All = ({ at }) => <><Sum /><Tabs at={at} /><Board at={at} /><Suspense fallback="…"><Late /></Suspense></>;
const text = (e) => e.innerHTML.replace(/<!--.*?-->/gs, "").replace(/ style="[^"]*"/g, ""), wait = (ms) => new Promise((d) => setTimeout(d, ms));
const out = [], every = (l, f) => l.forEach((r) => (f(r), every(r.kids, f)));
window.run = async () => {
  const [from, ms, only] = window.FROM, end = Date.now() + ms; let programs = 0, steps = 0;
  for (let seed = only || from; only ? seed === only : Date.now() < end && out.length < 4; seed++) {
    n = (seed * 7919) % 2147483647; ids = 0; programs++; heavy = pick(3); let pages = 0; slow.clear();
    other = store({ n: 0 });
    app = store({ title: "a", page: 0, rows: [row(), row(), row()], more: [row(), row()], picked: null, show: true, sum: computed(function () { return this.rows.reduce((a, r) => a + (r.on ? r.t : 0), 0); }) });
    const h = history(app), box = document.body.appendChild(document.createElement("main")), root = createRoot(box), strict = !pick(2), at = { tab: "rows" }, draw = (to, at) => to.render(strict ? <StrictMode><All at={at} /></StrictMode> : <All at={at} />), log = [];
    draw(root, at); while (!at.go) await wait(0);
    const any = () => { const l = []; every([...app.rows, ...app.more], (r) => l.push(r)); return l[pick(l.length || 1)]; }, lists = () => [app.rows, app.more, any()?.kids ?? app.rows][pick(3)];
    const acts = { t: () => { const r = any(); if (r) r.t = pick(5); }, on: () => { const r = any(); if (r) r.on = !r.on; }, push: () => lists().push(row(1)), front: () => lists().unshift(row(1)), out: () => { const l = lists(); l.splice(pick(l.length + 1), 1 + pick(2)); }, turn: () => lists().reverse(), sort: () => lists().sort((a, b) => a.t - b.t), move: () => { const l = lists(); if (l.length > 1) l.splice(pick(l.length), 0, ...l.splice(pick(l.length), 1)); }, filter: () => (app.rows = app.rows.filter((r) => r.t)), again: () => (app.rows = JSON.parse(JSON.stringify(app.rows))), pick: () => (app.picked = pick(3) ? any() ?? null : null), show: () => (app.show = !app.show), title: () => (app.title = "abc"[pick(3)]), n: () => other.n++, page: () => pick(3) || (app.page = ++pages), across: () => { const r = app.rows.pop(); if (r) app.more.push(r); },
      undo: () => h.undo(), redo: () => h.redo(), tab: () => at.go(["rows", "more"][pick(2)]), slowly: () => at.go(["rows", "more"][pick(2)], true), draw: () => draw(root, at), more: () => at.more(), more2: () => at.more(true), slowly2: () => acts.slowly(), slowly3: () => acts.slowly(), page2: () => acts.page(), during: async () => { acts.slowly(); await wait(pick(12)); acts[["t", "on", "push", "n", "title", "page"][pick(6)]](); }, waits: async () => { app.page = ++pages; await wait(pick(8)); acts[["page2", "n"][pick(2)]](); }, inTransition: () => startTransition(() => { const r = any(); if (r) r.t = pick(5); other.n++; }), beat: () => {} }, names = Object.keys(acts);
    for (let step = 0; step < 20; step++) {
      for (let k = 1 + pick(4); k--; ) { const name = names[pick(names.length)]; log.push(name); await acts[name](); if (!pick(3)) { log.push("·"); await wait(pick(3) * 3); } }
      await wait(0); steps++;
      const to = {}, copy = document.body.appendChild(document.createElement("aside")), fresh = createRoot(copy); draw(fresh, to); while (!to.go) await wait(0); to.go(at.tab);
      let a, b; for (let i = performance.now(); a === undefined || (a !== b && performance.now() < i + 1500); ) { await wait(0); a = text(box); b = text(copy); } fresh.unmount(); copy.remove(); // React shows a fallback for 300 ms at least
      if (a !== b) { let i = 0; while (a[i] === b[i]) i++; out.push(`WRONG seed ${seed} step ${step}${strict ? ", strict" : ""}: ${log.slice(-9).join(" | ")}\n   is  …${a.slice(Math.max(0, i - 60), i + 90)}\n   not …${b.slice(Math.max(0, i - 60), i + 90)}`); break; }
    }
    h.destroy(); root.unmount(); box.remove();
  }
  out.push(`${programs} programs, ${steps} steps, ${runs} drawings of a row, ${out.length} wrong`); return out;
};
