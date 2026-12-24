// A bug report that runs: the first state, what the user did, and what changed without the user (timers, server).
import { apply, diff } from "../rec-diff/diff.js";
/** A selector that finds `el` again under `root`: by id, name or data attribute, else by place. */
export const selector = (el, root) => {
  const parts = [];
  for (; el && el !== root; el = el.parentElement) {
    const a = ["id", "name", ...[...el.attributes].map((q) => q.name).filter((n) => n.startsWith("data-"))].find((n) => el.getAttribute(n));
    parts.unshift(a ? `[${a}=${JSON.stringify(el.getAttribute(a))}]` : `${el.localName}:nth-child(${[...el.parentElement.children].indexOf(el) + 1})`);
    if (a === "id") break;
  }
  return parts.join(" > ");
};
/** `read()` gives a plain snapshot of the state. Returns the report: `{ first, steps, error }`. */
export const record = (root, read, types = ["click", "input", "change", "submit"]) => {
  let now = read(); const report = { first: structuredClone(now), steps: [] }, steps = report.steps;
  // What changed since the last look was not done by the user.
  const look = () => { const next = read(), d = diff(now, next); now = structuredClone(next); return d; };
  const outside = () => { const d = look(); if (d.length) steps.push({ change: d }); };
  const onEvent = (e) => {
    outside();
    steps.push({ do: e.type, at: selector(e.target, root), ...("value" in e.target && e.type !== "click" && { value: e.target.value }) });
    setTimeout(look);
  };
  const failed = (e) => { report.error ??= String(e.error?.message ?? e.reason?.message ?? e.message); }, win = root.ownerDocument.defaultView;
  types.forEach((t) => root.addEventListener(t, onEvent, true)); win.addEventListener("error", failed);
  return { report, stop() { outside(); types.forEach((t) => root.removeEventListener(t, onEvent, true)); win.removeEventListener("error", failed); return report; } };
};
/** Plays a report in a page. `start(root, first)` mounts the app and returns its state. Gives the error, or nothing. */
export const play = async (doc, start, { first, steps }) => {
  const win = doc.defaultView, root = doc.body.appendChild(doc.createElement("div")); let error;
  const failed = (e) => { error ??= String(e.error?.message ?? e.message); e.preventDefault(); }, wait = () => new Promise((d) => setTimeout(d));
  win.addEventListener("error", failed);
  try {
    const s = start(root, structuredClone(first)); await wait();
    for (const q of steps) {
      if (q.change) apply(s, q.change);
      else { const el = root.querySelector(q.at); if (!el) continue; if (q.value !== undefined) el.value = q.value; if (q.do === "click") el.click(); else el.dispatchEvent(new win.Event(q.do, { bubbles: true, cancelable: true })); }
      await wait(); if (error) return error;
    }
  } catch (e) { return error ?? String(e.message); } finally { win.removeEventListener("error", failed); root.remove(); }
  return error;
};
/** The same report with as few steps, rows and keys as still give the same error. */
export const shrink = async (doc, start, report) => {
  const bad = async (r) => (await play(doc, start, r)) === report.error; let best = { first: report.first, steps: report.steps }, plays = 0;
  for (let size = best.steps.length >> 1; size; size >>= 1) for (let i = 0; i < best.steps.length; ) { const less = { ...best, steps: best.steps.toSpliced(i, size) }; plays++; if (await bad(less)) best = less; else i += size; }
  const cut = async (get) => { for (let i = get(best.first)?.length - 1; i >= 0; i--) { const first = structuredClone(best.first); get(first).splice(i, 1); plays++; if (await bad({ ...best, first })) best = { ...best, first }; } };
  for (const k in best.first) if (Array.isArray(best.first[k])) await cut((s) => s[k]);
  return { ...best, error: report.error, plays };
};
/** The report as a test file. It fails until the bug is fixed. */
export const toTest = ({ first, steps, error }, app, lib) => `import test from "node:test"; import assert from "node:assert/strict";
import { page } from ${JSON.stringify(lib)};

test(${JSON.stringify("no error: " + error)}, async () => {
  const { click, type, change, done } = await page(${JSON.stringify(app)}, ${JSON.stringify(first)});
${steps.map((s) => "  " + (s.change ? `await change(${JSON.stringify(s.change)}); // not by the user` : s.do === "click" ? `await click(${JSON.stringify(s.at)});` : `await type(${JSON.stringify(s.at)}, ${JSON.stringify(s.value ?? "")}, ${JSON.stringify(s.do)});`)).join("\n")}
  assert.equal(done(), undefined);
});
`;
