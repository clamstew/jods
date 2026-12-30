// What agents propose, in every page of the app: yes or no to each change. Its styles and those of the app do not touch each other.
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { sync } from "jods/live";
import { define, store } from "jods/web";

/** What waits, one store for each address that this page shares. The connections of the app say which. This file is there before the app */
const all = store({ rooms: [] }), seen = new Set(), { WebSocket } = window;
window.WebSocket = class extends WebSocket {
  constructor(url, more) {
    super(url, more);
    const { host, pathname } = new URL(url, location);
    if (host !== location.host || pathname.startsWith("/@") || seen.has(pathname)) return;
    seen.add(pathname);
    const room = store({ address: pathname, rows: [], note: "" });
    sync(room, "/@agents" + pathname);
    all.rooms.push(room);
  }
};

/** Yes or no to these. Without rows it is only a message */
const decide = (address, said, rows = [], yes = false) => fetch("/@agents" + address, { method: "POST", body: JSON.stringify({ rows, yes, said }) });
const say = (v) => (v === null || v === "" ? "nothing" : typeof v === "boolean" ? (v ? "☑" : "☐") : typeof v === "object" ? JSON.stringify(v) : String(v));
/** The rest of a new row, without what is empty */
const rest = ({ is, name }) => Object.entries(is ?? {}).filter(([key, v]) => key !== "id" && v !== name && v !== false && v !== "" && v !== null).map(([key, v]) => `${key}: ${say(v)}`).join(", ");
const place = (...parts) => html`<small>${parts.join(" › ")}</small>`;
const what = (row) => {
  const { kind, name, was, is, where } = row;
  if (kind === "order") return html`${place(...where, "new order")} <ins>${name}</ins>`;
  if (name && kind === "add") return html`${place(...where, "new")} <ins>${name}</ins> ${typeof is === "object" ? rest(row) : ""}`;
  if (name && kind === "remove") return html`${place(...where, "remove")} <del>${name}</del>`;
  // Where the name itself changes, it is there already
  return html`${place(...where.filter((one) => one !== was))} <del>${say(was)}</del> <ins>${say(is)}</ins>`;
};

class Waiting extends JodsElement {
  static shadow = true;
  static styles = `
    aside { position: fixed; right: 1rem; bottom: 1rem; z-index: 2147483647; width: min(24rem, calc(100vw - 2rem)); box-sizing: border-box; padding: .8rem 1rem;
      font: 15px/1.4 system-ui, sans-serif; color-scheme: light dark; color: CanvasText; background: Canvas; border: 1px solid color-mix(in srgb, CanvasText 25%, Canvas); border-radius: 12px; box-shadow: 0 8px 30px rgb(0 0 0 / .25); }
    summary { font-weight: bold; cursor: pointer; }
    ul { margin: .5rem -1rem 0; padding: 0 1rem; list-style: none; max-height: 45vh; overflow: auto; overscroll-behavior: contain; }
    li, div { display: flex; align-items: center; gap: .5rem; padding: .4rem 0; }
    li { border-top: 1px solid color-mix(in srgb, CanvasText 12%, Canvas); }
    p { flex: 1; margin: 0; overflow-wrap: anywhere; }
    small { display: block; opacity: .75; }
    ins { text-decoration: none; background: color-mix(in srgb, #1a7f37 22%, Canvas); }
    del { background: color-mix(in srgb, #cf222e 18%, Canvas); }
    button { font: inherit; padding: .25rem .7rem; min-height: 2rem; border: 1px solid color-mix(in srgb, CanvasText 30%, Canvas); border-radius: 8px; background: Canvas; color: CanvasText; cursor: pointer; }
    footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; padding-top: .7rem; border-top: 1px solid color-mix(in srgb, CanvasText 12%, Canvas); }
    form { flex: 1 1 10rem; display: flex; }
    input { flex: 1; min-width: 0; font: inherit; color: inherit; background: transparent; padding: .25rem .5rem; border: 1px solid color-mix(in srgb, CanvasText 30%, Canvas); border-radius: 8px; }
  `;
  render() {
    const rooms = all.rooms.filter(({ rows, note }) => rows.length || note), count = rooms.flatMap(({ rows }) => rows).length;
    if (!rooms.length) return null;
    const words = () => {
      const field = this.shadowRoot.querySelector("input"), said = field.value;
      field.value = "";
      return said;
    };
    const every = yes => {
      const said = words();
      rooms.forEach(({ address, rows }) => rows.length && decide(address, said, rows, yes));
    };
    const send = event => {
      event.preventDefault();
      const said = words();
      rooms.forEach(({ address }) => decide(address, said));
    };
    return html`
      <aside aria-label="From an agent" aria-live="polite">
        <details open>
          <summary>${count ? `An agent proposes ${count === 1 ? "a change" : count + " changes"}` : "An agent says"}</summary>
          ${rooms.map(({ address, note }) => note && html`<div key=${address}><p>${note}</p> <button @click=${() => decide(address, words())}>OK</button></div>`)}
          <ul>
            ${rooms.flatMap(({ address, rows }) => rows.map(row => html`
              <li key=${row.id}>
                <p>${what(row)} ${row.why && html`<small>“${row.why}”</small>`}</p>
                <button @click=${() => decide(address, words(), [row], true)}>Yes</button>
                <button @click=${() => decide(address, words(), [row], false)}>No</button>
              </li>`))}
          </ul>
          <footer>
            <form @submit=${send}><input placeholder="Say why, or what else" aria-label="Say something to the agent" autocomplete="off" /></form>
            ${count > 1 && html`
              <button @click=${() => every(true)}>Yes to all</button>
              <button @click=${() => every(false)}>No to all</button>`}
          </footer>
        </details>
      </aside>`;
  }
}
define("jods-waiting", Waiting);
document.body.append(document.createElement("jods-waiting"));
