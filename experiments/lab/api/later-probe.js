import { store, html, later, JodsElement, define } from "lib"; import { json } from "jods"; import { history } from "jods/history";
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), after = (ms, value, bad) => new Promise((ok, no) => setTimeout(bad ? no : ok, ms, value));
window.result = (async () => {
  const out = {}, s = store({ user: null, raw: null }), seen = []; let draws = 0;
  class V extends JodsElement { render() { draws++; const u = s.user; return html`${!u ? "nothing" : u.waiting ? (u.value ? "old " + u.value.name : "waiting") : u.error ? "failed: " + u.error.message : "ready " + u.value.name}`; } } define("x-v", V);
  const el = document.createElement("x-v"); document.body.append(el); new MutationObserver(() => seen.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
  later(s, "user", after(10, { name: "Ann" })); await wait(40); out.ready = seen.splice(0); out.draws = draws;
  later(s, "user", after(10, { name: "Bo" })); await wait(40); out.reloadKeepsOld = seen.splice(0);
  later(s, "user", after(30, { name: "slow, first" })); later(s, "user", after(5, { name: "fast, second" })); await wait(60); out.race = seen.splice(0);
  later(s, "user", after(5, new Error("no network"), true)); await wait(30); out.failed = seen.splice(0); out.stillError = s.user.error instanceof Error;
  later(s, "user", after(5, { name: "Cy" })); out.savedWhileWaiting = JSON.stringify(json(s).user); await wait(30); s.user.value.name = "edited"; await wait(5); out.editAnswer = el.textContent;
  const t = store({ user: null }), past = history(t); later(t, "user", after(5, { name: "Di" })); await wait(30); past.back(); await wait(5); out.undoOnce = JSON.stringify(t.user);
  s.raw = after(1, "x"); try { out.promiseInStoreToday = String(await s.raw); } catch (e) { out.promiseInStoreToday = "throws " + e.message; }
  try { const p = document.createElement("div"); class R extends JodsElement { render() { return html`${s.raw}`; } } define("x-r", R); const r = document.createElement("x-r"); document.body.append(r); out.promiseInTemplateToday = r.textContent; } catch (e) { out.promiseInTemplateToday = e.message; }
  return out;
})();
