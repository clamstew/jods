import { afterEach, expect, it, vi } from "vitest";
import { batch } from "../../batch";
import { history } from "../../history";
import { computed, store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html";

// Random programs: an element without functions in its holes, and three with functions in random ones, show the same store.
// After each step they show the same page, with the same rows kept, and no function is watched that a new element would not have.
const tick = () => new Promise((done) => setTimeout(done));
let s: any, total: () => number, mask: number;

class Plain extends JodsElement {
  fn = 0;
  draws = 0;
  fixed: any; // the same result in each drawing
  /** The value, or in the other elements a function for the holes that `mask` says. */
  f(hole: number, value: () => any) {
    return this.fn && (mask >> hole) & 1 ? value : value();
  }
  line(row: any, i: number) {
    return html`<li key=${row.id} data-k=${row.id} title=${this.f(0, () => row.t)} class="x ${this.f(1, () => (s.sel === row.id ? "on" : ""))}" ?hidden=${this.f(2, () => row.off)}>
      ${this.f(3, () => i)}.${this.f(4, () => row.t)}
      ${this.f(5, () => row.kids.map((kid: any) => html`<i key=${kid.id} data-k=${kid.id}>${this.f(6, () => kid.t)}</i>`))}
      ${this.f(7, () => (row.sub ? html`<u>${this.f(8, () => row.sub.v)}</u>` : "-"))}</li>`;
  }
  render() {
    this.draws++;
    if (s.gone) return s.gone === 1 ? null : html`<p>gone</p>`;
    this.fixed ||= html`<h2>${() => s.title}</h2>`;
    return html`<h1>${this.f(9, () => s.title)} ${this.f(10, () => total())}</h1>${this.fn ? this.fixed : html`<h2>${s.title}</h2>`}
      <ul>${this.f(11, () => s.rows.map((row: any, i: number) => this.line(row, i)))}</ul>
      ${this.f(12, () => (s.user ? html`<p key=${s.k}>${this.f(13, () => s.user.name)}<q key=${s.k} title=${this.f(14, () => s.user.name)}>${this.f(15, () => [s.title, s.user.name])}</q></p>` : null))}
      ${this.f(16, () => s.rows.map((row: any) => html`<s>${this.f(17, () => row.t)}</s>`))}<input value=${this.f(18, () => s.title)} />`;
  }
}
class Live extends Plain {
  fn = 1;
}
class LiveStore extends Live {
  get store() {
    return s;
  }
}
class LiveOnrender extends Live {
  seen = "";
  onrender() {
    this.seen = this.textContent!;
  }
}
const kinds = [Plain, Live, LiveStore, LiveOnrender];
kinds.forEach((kind, i) => kind.define(`hole-random-${i}`));
afterEach(() => vi.restoreAllMocks());

it.each(Array.from({ length: 25 }, (_, i) => i + 1))("random program %i", async (seed) => {
  const error = vi.spyOn(console, "error");
  let x = (seed * 2654435761) >>> 0, id = 0;
  const rnd = (n: number) => ((x ^= x << 13), (x >>>= 0), (x ^= x >>> 17), (x ^= x << 5), (x >>>= 0), x % n);
  const item = () => ({ id: ++id, t: `t${rnd(9)}`, off: !rnd(4), kids: Array.from({ length: rnd(3) }, () => ({ id: ++id, t: `k${rnd(9)}` })), ...(rnd(2) && { sub: { v: rnd(9) } }) });
  mask = rnd(3) ? rnd(1 << 19) : -1;
  s = store({ title: "A", sel: 1, k: 1, gone: 0, user: null, rows: [item(), item(), item()] } as any);
  total = computed(() => s.rows.reduce((sum: number, row: any) => sum + row.kids.length, 0));
  const past = history(s), row = () => s.rows[rnd(s.rows.length || 1)];
  const els = kinds.map((_, i) => document.body.appendChild(document.createElement(`hole-random-${i}`)) as any);
  const steps: (() => unknown)[] = [
    () => (s.title = `T${rnd(5)}`),
    () => s.rows.push(item()),
    () => s.rows.unshift(item()),
    () => s.rows.splice(rnd(4), 1 + rnd(2)),
    () => s.rows.reverse(),
    () => s.rows.sort((a: any, b: any) => a.t.localeCompare(b.t) || a.id - b.id),
    () => row() && (row().t = `e${rnd(9)}`),
    () => row()?.kids.push({ id: ++id, t: "new" }),
    () => row()?.kids.reverse(),
    () => delete row()?.sub,
    () => row() && (row().sub = { v: rnd(5) }),
    () => (s.sel = row()?.id ?? 0),
    () => (s.user = s.user ? null : { name: `n${rnd(5)}` }),
    () => s.user && (s.user.name = `N${rnd(9)}`),
    () => s.k++,
    () => (s.gone = s.gone ? 0 : 1 + rnd(2)),
    () => past.undo(),
    () => past.redo(),
    () => batch(s, () => ((s.title = "B"), s.rows.push(item()), (s.rows[0].t = "b"), (s.user = s.user ? null : { name: "b" }))),
    () => { const el = els[1 + rnd(3)]; el.remove(); if (rnd(2)) document.body.append(el); },
    () => els.forEach((el) => el.isConnected || document.body.append(el)),
    () => els[rnd(4)].update(),
  ];
  const page = (el: Element) => el.innerHTML.replace(/<!--.*?-->/g, ""), known = new WeakSet<Element>();
  const kept = (el: Element) => [...el.querySelectorAll("[data-k]")].map((node) => { const old = known.has(node); known.add(node); return `${(node as any).dataset.k}${old ? "" : " new"}`; });
  for (let step = 0; step < 25; step++) {
    const away = els.map((el) => !el.isConnected);
    for (let n = rnd(3) ? 1 : 2 + rnd(4); n--; ) steps[rnd(steps.length)]();
    await tick();
    const want = page(els[0]), rows = kept(els[0]);
    els.forEach((el, i) => {
      if (!i || !el.isConnected) return;
      expect(page(el), `step ${step}, element ${i}`).toBe(want);
      const mine = kept(el);
      if (!away[i]) expect(mine).toEqual(rows);
      if (i === 3) expect(el.seen).toBe(els[0].textContent);
    });
    const fresh = kinds.slice(1).map((_, i) => document.body.appendChild(document.createElement(`hole-random-${i + 1}`)) as any);
    fresh.forEach((el, i) => {
      if (els[i + 1].isConnected) expect(els[i + 1]._h?.size || 0).toBe(el._h?.size || 0);
      el.remove();
    });
  }
  expect(error).not.toHaveBeenCalled();
  expect(els[1].draws).toBeLessThanOrEqual(els[0].draws + 25);
  els.forEach((el) => el.remove());
});
