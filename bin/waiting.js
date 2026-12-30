// What agents propose, in every page of the app: yes or no to each change. Its styles and those of the app do not touch each other.
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { sync } from "jods/live";
import { define, store } from "jods/web";

const data = store({ rows: [] });
sync(data, "/@agents");

const decide = (rows, yes) => fetch("/@agents", { method: "POST", body: JSON.stringify({ rows, yes }) });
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
    aside { position: fixed; right: 1rem; bottom: 1rem; z-index: 2147483647; width: min(24rem, calc(100vw - 2rem)); max-height: 60vh; overflow: auto; box-sizing: border-box; padding: 1rem;
      font: 15px/1.4 system-ui, sans-serif; color-scheme: light dark; color: CanvasText; background: Canvas; border: 1px solid color-mix(in srgb, CanvasText 25%, Canvas); border-radius: 12px; box-shadow: 0 8px 30px rgb(0 0 0 / .25); }
    h2 { margin: 0 0 .5rem; font-size: 1em; }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: flex; align-items: center; gap: .5rem; padding: .4rem 0; border-top: 1px solid color-mix(in srgb, CanvasText 12%, Canvas); }
    p { flex: 1; margin: 0; overflow-wrap: anywhere; }
    small { display: block; opacity: .75; }
    ins { text-decoration: none; background: color-mix(in srgb, #1a7f37 22%, Canvas); }
    del { background: color-mix(in srgb, #cf222e 18%, Canvas); }
    button { font: inherit; padding: .25rem .7rem; min-height: 2rem; border: 1px solid color-mix(in srgb, CanvasText 30%, Canvas); border-radius: 8px; background: Canvas; color: CanvasText; cursor: pointer; }
    footer { display: flex; justify-content: flex-end; gap: .5rem; padding-top: .7rem; border-top: 1px solid color-mix(in srgb, CanvasText 12%, Canvas); }
  `;
  render() {
    if (!data.rows.length) return null;
    return html`
      <aside aria-label="What an agent proposes" aria-live="polite">
        <h2>An agent proposes</h2>
        <ul>
          ${data.rows.map(row => html`
            <li key=${row.id}>
              <p>${what(row)}</p>
              <button @click=${() => decide([row], true)}>Yes</button>
              <button @click=${() => decide([row], false)}>No</button>
            </li>`)}
        </ul>
        ${data.rows.length > 1 ? html`
          <footer>
            <button @click=${() => decide(data.rows, true)}>Yes to all</button>
            <button @click=${() => decide(data.rows, false)}>No to all</button>
          </footer>` : null}
      </aside>`;
  }
}
define("jods-waiting", Waiting);
document.body.append(document.createElement("jods-waiting"));
