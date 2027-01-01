// fields next to a plain model: select in three ways, radio, checkbox, text; options change together with the choice; somebody chooses
import { html, render } from "jods-src/html/runtime"; import { rng } from "./gen.js";
const T = {
  prop: (o, v, opt) => html`<select .value=${v}>${opt(o)}</select>`, attr: (o, v, opt) => html`<select value=${v}>${opt(o)}</select>`,
  sel: (o, v) => html`<select>${o.map((x) => html`<option key=${x} value=${x} ?selected=${x === v}>${x}!</option>`)}</select>`, selNo: (o, v) => html`<select>${o.map((x) => html`<option value=${x} ?selected=${x === v}>${x}!</option>`)}</select>`,
  selProp: (o, v) => html`<select>${o.map((x) => html`<option key=${x} value=${x} .selected=${x === v}>${x}!</option>`)}</select>`, selPropNo: (o, v) => html`<select>${o.map((x) => html`<option .selected=${x === v}>${x}</option>`)}</select>`,
  groups: (o, v) => html`<select>${[0, 1].map((g) => html`<optgroup label=${g}>${o.filter((x) => x.charCodeAt(0) % 2 === g).map((x) => html`<option key=${x} ?selected=${x === v}>${x}</option>`)}</optgroup>`)}</select>`,
  first: (o, v) => html`<select .value=${v ?? ""}><option value="">none</option>${o.map((x) => html`<option key=${x}>${x}</option>`)}</select>`,
  radio: (o, v) => html`<form>${o.map((x) => html`<input key=${x} type=radio name=g value=${x} .checked=${x === v}>`)}</form>`, radioA: (o, v) => html`<form>${o.map((x) => html`<input key=${x} type=radio name=g value=${x} ?checked=${x === v}>`)}</form>`, radioN: (o, v) => html`<form>${o.map((x) => html`<input type=radio name=g value=${x} ?checked=${x === v}>`)}</form>`,
};
const OPT = [(o) => o.map((x) => html`<option key=${x}>${x}</option>`), (o) => o.map((x) => html`<option>${x}</option>`), (o) => o.map((x) => html`<option key=${x} value=${x}>${x}?</option>`), (o) => html`${o.map((x) => html`<option>${x}</option>`)}`];
const shown = (box, k) => /radio/.test(k) ? box.querySelector("input:checked")?.value ?? null : box.querySelector("select").value;
export function run7(seed, steps) {
  const r = rng(seed), k = r.pick(Object.keys(T)), opt = r.pick(OPT), box = document.createElement("div"); document.body.append(box); const ALL = "abcdefgh".split(""); const live = /^(prop|selProp|selPropNo|first|radio)$/.test(k);
  const some = () => ALL.filter(() => r.chance(.5)).sort(() => r() - .5); let o = some(), v = r.pick(ALL), user = null; const hist = [];
  // want: what the field has to show. null: nobody knows
  const want = () => /radio/.test(k) ? (o.includes(v) ? v : undefined) : o.includes(v) ? v : k === "first" || k === "prop" || k === "attr" ? "" : undefined;
  try { for (let i = 0; i <= steps; i++) {
    hist.push(`${v} of ${o.join("")}`); render(box, T[k](o, v, opt)); const got = shown(box, k); let w = want();
    if (user === v) user = null; if (user !== null && !live) w = o.includes(user) ? user : undefined; // somebody chose: it stays while it is there
    if (w !== undefined && got !== w) return { seed, i, k, opt: OPT.indexOf(opt), got, want: w, user, hist: hist.slice(-4).join(" -> ") };
    if (user !== null && !o.includes(user)) user = null;
    for (let z = 1 + r.int(2); z--;) { const q = r.int(7); if (q === 0) o = some(); else if (q === 1) o = o.filter((x) => x !== r.pick(ALL)); else if (q === 2) o = [...o].sort(() => r() - .5); else if (q === 3) { const x = r.pick(ALL); if (!o.includes(x)) o = [x, ...o]; } else if (q === 4) o = []; else v = r.pick(ALL); }
    if (r.chance(.15) && o.length) { const now = [...box.querySelectorAll("option, input")].map((x) => x.value).filter(Boolean); if (now.length) { const u = r.pick(now); if (u === shown(box, k) || u === v) continue; user = u; hist.push("user " + user); if (/radio/.test(k)) { box.querySelector(`input[value=${user}]`).checked = true; } else box.querySelector("select").value = user; } }
  } return null; } finally { box.remove(); }
}
window.many7 = (from, n, steps) => { const bad = {}; let q = from; for (; q < from + n; q++) { let x; try { x = run7(q, steps); } catch (e) { x = { seed: q, k: "threw", e: e.stack.slice(0, 300) }; } if (x) (bad[x.k + (x.user ? " after a choice" : "")] ||= []).push(x); } return { programs: q - from, bad: Object.entries(bad).map(([k, v]) => ({ k, n: v.length, one: v.sort((a, b) => a.i - b.i).slice(0, 3) })) }; };
