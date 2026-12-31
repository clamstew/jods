import { both, end } from "./br.mjs";
const zombie = async ({ store, html, hydrate, JodsElement, tick }, parentFirst) => {
  const s = store({ items: [{ id: 1, name: "A" }, { id: 2, name: "B" }] });
  const log = [];
  class Row extends JodsElement { static props = { rid: 0 };
    render({ rid }) { const it = s.items.find(x => x.id === rid); log.push("row" + rid + (it ? "" : " GONE")); return (hydrate.html)`<b>${it.name}</b>`; } }
  class List extends JodsElement { render() { log.push("list"); return (hydrate.html)`${s.items.map(x => (hydrate.html)`<z-row key=${x.id} rid=${x.id}></z-row>`)}`; } }
  if (parentFirst) { List.define("z-list"); Row.define("z-row"); } else { Row.define("z-row"); List.define("z-list"); }
  await tick();
  log.push("|");
  s.items.shift(); await tick();
  return [log.join(" "), document.body.textContent.trim()];
};
const body = `<z-list><z-row rid="1"><b>A</b></z-row><z-row rid="2"><b>B</b></z-row></z-list>`;
await both("server HTML, row defined first", zombie, { body, arg: false });
await both("server HTML, list defined first", zombie, { body, arg: true });
await both("list moved in the page", async ({ store, html, JodsElement, tick }) => {
  const s = store({ items: [{ id: 1, name: "A" }, { id: 2, name: "B" }] });
  const log = [];
  class Row extends JodsElement { static props = { rid: 0 };
    render({ rid }) { const it = s.items.find(x => x.id === rid); log.push("row" + rid + (it ? "" : " GONE")); return html`<b>${it.name}</b>`; } }
  class List extends JodsElement { static shadow = true; render() { log.push("list"); return html`${s.items.map(x => html`<z-row key=${x.id} rid=${x.id}></z-row>`)}`; } }
  Row.define("z-row"); List.define("z-list");
  const el = document.createElement("z-list"); document.body.append(el);
  const div = document.createElement("div"); document.body.append(div);
  div.append(el);
  await tick(); log.push("|");
  s.items.shift(); await tick();
  return [log.join(" "), el.shadowRoot.textContent.trim()];
});
end();
