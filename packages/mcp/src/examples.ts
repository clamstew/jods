import { JODS_VERSION } from "./constants.js";

type Example = { subpath: string; code: string; notes: string[] };

// Every example here is type-checked and run by __tests__/run-examples.test.ts.
// No optional parentheses: `() => todo.done = !todo.done`, `todo => ...`.
const EXAMPLES = {
  app: {
    subpath: "jods/html",
    code: `import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

type Todo = { id: number; text: string; done: boolean };

const todos = store({
  items: [] as Todo[],
  left: computed((): number => todos.items.filter(t => !t.done).length),
});
persist(todos, "todos", { validate: data => Array.isArray(data.items) });
const todosHistory = history(todos); // after persist()

// What someone is typing: its own store, so it is not saved and makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  todos.items.push({ id: Date.now(), text, done: false });
  form.text = "";
}

class TodoApp extends JodsElement {
  render() {
    return html\`
      <form @submit=\${add}>
        <label>New todo <input .value=\${form.text} @input=\${e => form.text = e.target.value} /></label>
        <button>Add</button>
      </form>
      <ul>
        \${todos.items.map(
          todo => html\`<li key=\${todo.id}>
            <label>
              <input type="checkbox" .checked=\${todo.done} @change=\${() => todo.done = !todo.done} />
              \${todo.text}
            </label>
            <button @click=\${() => todos.items = todos.items.filter(t => t.id !== todo.id)}>Remove</button>
          </li>\`
        )}
      </ul>
      <p>\${todos.left} left</p>
      <button ?disabled=\${!todosHistory.canUndo} @click=\${todosHistory.undo}>Undo</button>
      <button ?disabled=\${!todosHistory.canRedo} @click=\${todosHistory.redo}>Redo</button>
    \`;
  }
}
TodoApp.define("todo-app");
`,
    notes: [
      "These import paths are exact. A component is a class with render(), registered after it with .define(). In the page: <todo-app></todo-app>.",
      "render() runs again when a store value it read changes: once per event, right after your handler. Focus and typed text stay. There is no shadow root, so the page's CSS applies.",
      'Change the store directly: todos.items.push(x), todo.done = true. No copies with map() or {...}. Removing with filter() is fine.',
      "computed: read todos.left, without () or .value.",
      "persist(store, key) loads at once and saves by itself, undone changes too. When validate returns false, the start values stay. Open tabs follow each other too, so do not add sync for that. What belongs to one tab goes in another store.",
      "Undo is .undo(), redo is .redo(). history() after persist(). One turn is one step; `${h.currentIndex} / ${h.length}`; travelTo(h.length) is latest. Across turns, { throttleMs }.",
      "html: @event, .property (inputs, textarea, objects), ?attribute (on or off), attribute=${value}, key=${id} on a row's first element. Text is escaped. null and false show nothing. Return one template, never a bare list.",
      '@submit does not reload the page: no preventDefault(). Other buttons in a form need type="button".',
      'Edit form with Save: <form @submit=${e => { todo.text = e.target.elements.text.value; e.target.reset(); }}> with <input name="text" value=${todo.text}>. Not .value= here: each render would put the saved text back. In a <textarea>: .defaultValue=. As a component, with a key: <main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main> (before 5.0, key only works in its own html: ${html`<todo-edit key=...>`}). No copied draft.',
      "Props: static props = { todo: null as any }, render({ todo }: typeof TodoRow.props), and <todo-row .todo=${todo}>.",
      "Own UI: state = store({ open: false }). Plain fields not reactive (_x/#x). Share: import, prop, ancestor().",
      // Without this server, that page has no other topics: page.ts leaves these two notes out.
      'To tell people that a save failed, for example because the storage is full: persist(todos, "todos", { onError: () => (page.warning = "Not saved") }), with page as a store that is not saved. Without it, only the console says so. Also in jods/persist/session and jods/persist/indexeddb. More: get_jods_example with topic persist.',
      'Short forms. A part without its own state can be a function: const badge = user => html`<b>${user.name}</b>`, used as ${badge(user)}. Only if it is there: ${user.note && html`...`}, but count > 0 && ... for a number, because 0 shows. A form with several fields: Object.assign with FormData (topic edit). Several pages: one object with a view for each (topic pages). More: get_jods_example with a topic.',
    ],
  },
  store: {
    subpath: "jods",
    code: `import { store } from "jods";

const cart = store({ items: [{ id: 1, qty: 1 }], note: "" });

cart.note = "Gift";
cart.items[0].qty++;
cart.items.push({ id: 2, qty: 1 });
`,
    notes: ["Change the store directly. No setters, no copies."],
  },
  computed: {
    subpath: "jods",
    code: `import { store, computed } from "jods";

const cart = store({
  items: [{ price: 5, qty: 2 }],
  total: computed((): number => cart.items.reduce((sum, item) => sum + item.price * item.qty, 0)),
});
cart.total; // 10
`,
    notes: ["Read it like a value, without (). In TypeScript, write the return type."],
  },
  subscribe: {
    subpath: "jods",
    code: `import { store, onUpdate } from "jods";

const counter = store({ count: 0 });
const stop = onUpdate(counter, () => console.log(counter.count));
counter.count++;
stop();
`,
    notes: [
      "For logging and requests. Components do not need it.",
      "Runs again when something it read changed. It gets no arguments: read from the store.",
      "Runs once at the start too, before any change. Skip that call when you send changes to a server.",
      "Then once when your code is done, however many writes it made. Does the next line need the result, as in a test? Call flush() from jods first.",
    ],
  },
  batch: {
    subpath: "jods",
    code: `import { store, flush, onUpdate } from "jods";

const user = store({ name: "Ada", age: 36 });
onUpdate(user, () => console.log(user.name, user.age));

user.name = "Grace";
user.age = 40;
flush(); // logs "Grace 40", once
`,
    notes: [
      "Several writes are one update and one undo step already: write them one after the other. onUpdate, components and undo hear once, when your code is done.",
      "flush() is for code whose next line needs the result, for example to focus a field that is only drawn now. batch(user, () => { ... }) from jods/batch does the same: when it returns, the page is drawn.",
    ],
  },
  diff: {
    subpath: "jods/diff",
    code: `import { json, onUpdate, store } from "jods";
import { diff } from "jods/diff";

const cart = store({ count: 1 });
let before = json(cart);
onUpdate(cart, () => {
  const now = json(cart);
  console.log(diff(before, now));
  before = now;
});
cart.count++;
`,
    notes: [
      "Import diff from jods/diff. It is no longer on the main jods entry.",
      "It returns what changed, or undefined if nothing did.",
    ],
  },
  i18n: {
    subpath: "jods/i18n",
    code: `import { store } from "jods";
import { i18n, type I18nState } from "jods/i18n";

export const i18nStore = store<I18nState>({
  locale: "en",
  fallback: "en",
  messages: { en: { cart: { items: { one: "{count} item", other: "{count} items" } } } },
});
export const t = i18n(i18nStore);

t("cart.items", { count: 2 }); // "2 items"
`,
    notes: [
      'Call t() in render(), so a language change (i18nStore.locale = "es") updates the component.',
      "Keep keys and data in other stores, never translated text.",
    ],
  },
  ancestor: {
    subpath: "jods/element",
    code: `import { store } from "jods";
import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";

export class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  render() {
    return html\`<slot></slot>\`;
  }
}
XTabs.define("x-tabs");

class XTab extends JodsElement {
  static props = { name: "" };
  render({ name }: typeof XTab.props) {
    const { tabs } = ancestor(this, XTabs);
    return html\`<button @click=\${() => { tabs.active = name; }}>
      \${name}\${tabs.active === name ? " (on)" : ""}
    </button>\`;
  }
}
XTab.define("x-tab");
`,
    notes: [
      "ancestor(el, ParentClass) walks assigned slots, parent nodes, and shadow hosts. Throws by default; { optional: true } returns null.",
      "Prefer the parent class, not a string tag.",
      "JodsElement already re-renders when a store key that render() read changes. No second subscription.",
    ],
  },
  html: {
    subpath: "jods/html",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  render() {
    return html\`
      <button ?disabled=\${counter.count === 0} @click=\${() => counter.count--}>-</button>
      <b class="count \${counter.count > 9 ? "big" : ""}">\${counter.count}</b>
      <button @click=\${() => counter.count++}>+</button>
      \${counter.count > 9 && html\`<p>That is a lot.</p>\`}
    \`;
  }
}
XCounter.define("x-counter");
`,
    notes: [
      '${value}: text (always escaped), a template or a list. null, false and "" show nothing, but 0 shows: count > 0 && html`...`.',
      "A part without its own state can be a function: const badge = user => html`<b>${user.name}</b>`, used as ${badge(user)}. It renders with the component that calls it.",
      "@event, .property (inputs, objects, lists), ?attribute (on or off), attribute=${value}.",
      "false removes an attribute. aria-expanded=${open} writes the words true and false.",
      "Only what changed is updated, so inputs keep their focus and text.",
      "State for one element only: state = store({ ... }) and render({ state }). Plain fields are not reactive; use _x or #x for bookkeeping.",
      "Timers and page events: start them in onconnect(), with { signal: this.signal } or a clean-up in ondisconnect().",
      'A keyboard shortcut must not run while someone types: if ((e.composedPath()[0] as Element).closest("input, textarea, select, [contenteditable]")) return. In a shadow root, e.target is not the field.',
    ],
  },
  pages: {
    subpath: "jods/html",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const nav = store({ page: location.hash });
addEventListener("hashchange", () => nav.page = location.hash);

const cart = store({ items: ["Acorn", "Leaf"] });

// Views without their own state: functions, no elements.
const homePage = () => html\`<h1>Home</h1>\`;
const cartPage = () => html\`<h1>Cart</h1> <p>\${cart.items.length} items</p>\`;
const helpPage = () => html\`<h1>Help</h1>\`;
const pages: Record<string, typeof homePage> = { "#cart": cartPage, "#help": helpPage };

class MyApp extends JodsElement {
  render() {
    return html\`
      <nav><a href="#">Home</a> <a href="#cart">Cart</a> <a href="#help">Help</a></nav>
      <main>\${(pages[nav.page] ?? homePage)()}</main>
    \`;
  }
}
MyApp.define("my-app");
`,
    notes: [
      "One object with a view for each page, not a chain of conditions. Keep ?? homePage: without it, render() fails for an unknown address, and the old page stays.",
      "Links and the Back button work. For addresses without #, or data loaded for each page, use a router.",
    ],
  },
  form: {
    subpath: "jods/html",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const form = store({ email: "", plan: "free", news: false, sent: "" });

class SignUp extends JodsElement {
  render() {
    return html\`
      <form @submit=\${() => form.sent = form.email}>
        <input type="email" required aria-label="Email"
          .value=\${form.email} @input=\${e => form.email = e.target.value} />
        <select aria-label="Plan" .value=\${form.plan} @change=\${e => form.plan = e.target.value}>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
        </select>
        <label><input type="checkbox" .checked=\${form.news} @change=\${() => form.news = !form.news} /> News</label>
        <button>Sign up</button>
        <button type="button" @click=\${() => form.email = ""}>Clear</button>
      </form>
      \${form.sent && html\`<p>Sent to \${form.sent}</p>\`}
    \`;
  }
}
SignUp.define("sign-up");
`,
    notes: [
      "@submit on a form without action or method does not reload the page: no preventDefault() needed.",
      'A button that should not send the form needs type="button".',
    ],
  },
  edit: {
    subpath: "jods/html",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const todos = store({ items: [{ id: 1, text: "Try jods" }] });

class TodoEdit extends JodsElement {
  static props = { todo: null as any };
  render({ todo }: typeof TodoEdit.props) {
    return html\`
      <form @submit=\${e => {
        todo.text = e.target.elements.text.value;
        e.target.reset();
      }}>
        <input name="text" aria-label="Todo" value=\${todo.text} />
        <button>Save</button>
      </form>
    \`;
  }
}
TodoEdit.define("todo-edit");

class TodoPage extends JodsElement {
  render() {
    return html\`\${todos.items.map(todo => html\`<todo-edit key=\${todo.id} .todo=\${todo}></todo-edit>\`)}\`;
  }
}
TodoPage.define("todo-page");
`,
    notes: [
      "A form with a Save button: the page holds the draft, so no copy of it in a store.",
      "Several fields: Object.assign(todo, Object.fromEntries(new FormData(e.target))) takes all that have a name, as text. Convert numbers after it. A checkbox that is off is missing there: todo.done = e.target.elements.done.checked.",
      "value= sets the start value, so typed text stays when the component renders or its row moves. .value= would put the saved text back. In a <textarea>, use .defaultValue=.",
      "With the key, typed text stays with its item, and is not saved into another one. Also outside a list: <main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>. Before 5.0, a key only works on the first element of its own html: <main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>.",
      "After reset(), the field shows the store again, also when an undo or another tab changes it.",
    ],
  },
  list: {
    subpath: "jods/html",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const todos = store({ items: [{ id: 1, text: "Try jods", done: false }] });

class TodoList extends JodsElement {
  render() {
    return html\`<ul>
      \${todos.items.map(
        todo => html\`<li key=\${todo.id}>
          <input type="checkbox" aria-label=\${todo.text} .checked=\${todo.done} @change=\${() => todo.done = !todo.done} />
          \${todo.text}
        </li>\`
      )}
    </ul>\`;
  }
}
TodoList.define("todo-list");

todos.items.push({ id: 2, text: "Ship it", done: false });
`,
    notes: [
      "key=${id} on the row's first element keeps its elements when rows move.",
      "Never return a bare list. Without a <ul>: return html`${rows}`.",
      "Over 1,000 rows that change several times a second: topic rows.",
    ],
  },
  rows: {
    subpath: "jods/html",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const market = store({ stocks: [{ id: "ACME", price: 10 }] });

class StockRow extends JodsElement {
  static props = { stock: null as any };
  render({ stock }: typeof StockRow.props) {
    return html\`\${stock.id}: \${stock.price}\`;
  }
}
StockRow.define("stock-row");

class StockList extends JodsElement {
  render() {
    return html\`\${market.stocks.map(stock => html\`<stock-row key=\${stock.id} .stock=\${stock}></stock-row>\`)}\`;
  }
}
StockList.define("stock-list");

market.stocks[0].price = 11; // renders one row
`,
    notes: [
      "For busy lists of over 1,000 rows. Drawing and adding rows takes up to a third longer, so use topic list for the others.",
      "Pass the object itself, not a copy. The default is null: an object there would be shared by all rows.",
      "CSS: stock-row { display: block; }, or display: table-row in a table.",
    ],
  },
  props: {
    subpath: "jods/element",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

type User = { name: string };
const team = store({ lead: { name: "Ada" } as User });

class UserCard extends JodsElement {
  static props = { user: null as User | null, size: 40, compact: false };
  render({ user, size }: typeof UserCard.props) {
    return html\`<b style="font-size: \${size}px">\${user?.name}</b>\`;
  }
}
UserCard.define("user-card");

class TeamPage extends JodsElement {
  render() {
    return html\`<user-card .user=\${team.lead} size="24"></user-card>\`;
  }
}
TeamPage.define("team-page");
`,
    notes: [
      ".user=${...} for objects, lists and functions. Text, numbers and switches can be plain attributes.",
      "An object from a store stays live: change it anywhere (team.lead.name = ...), and the card updates.",
      "A list from a store too: this.items.push(x) changes it in the store. this.items = [...] would not reach the store.",
      "The element's own list (the default in static props) is shared by all elements: this.items = [...this.items, x].",
      "Do not name a prop id, title or hidden: HTML has those.",
      "Parent across Shadow DOM: ancestor(this, ParentClass) throws by default; { optional: true } for null. Walks slots.",
    ],
  },
  styles: {
    subpath: "jods/element",
    code: `import { JodsElement } from "jods/element";
import { html } from "jods/html";

class PriceTag extends JodsElement {
  static shadow = true;
  static styles = \`
    :host { display: inline-block; }
    b { color: var(--price-color, green); }
  \`;
  static props = { price: 0 };
  render({ price }: typeof PriceTag.props) {
    return html\`<b>\${price}</b>\`;
  }
}
PriceTag.define("price-tag");
`,
    notes: [
      "Only for widgets on other people's pages. Without static shadow, the page's CSS applies, and static styles does nothing.",
      "static styles takes CSS text, a CSSStyleSheet, or a list of them.",
      "The page's reset stays out too, so repeat it there: *, ::before, ::after { box-sizing: border-box; }",
    ],
  },
  element: {
    subpath: "jods/element",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";

const level = store({ value: 0.5 });

class LevelMeter extends JodsElement {
  canvas = document.createElement("canvas");

  build(root: ParentNode) {
    root.append(this.canvas);
  }

  render({ canvas }: LevelMeter) {
    const { value } = level;
    const pen = canvas.getContext("2d");
    pen?.clearRect(0, 0, canvas.width, canvas.height);
    pen?.fillRect(0, 0, canvas.width * value, canvas.height);
  }
}
LevelMeter.define("level-meter");
`,
    notes: [
      "For canvas, or when you change the elements yourself. Otherwise use jods/html. Coding agents should prefer jods/h for new apps.",
      "build(root) runs once, render() on each change of what it read.",
      "Own UI state: state = store({ ... }). A plain field such as open = false is not reactive; use _x or #x for bookkeeping.",
    ],
  },
  h: {
    subpath: "jods/h",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

class XCounter extends JodsElement {
  state = store({ count: 0 });
  b = h("b");

  build(root: ParentNode) {
    root.append(
      h("button", { onclick: () => this.state.count-- }, "-"),
      this.b,
      h("button", { onclick: () => this.state.count++ }, "+")
    );
  }

  render({ state, b }: XCounter) {
    b.textContent = String(state.count);
  }
}
XCounter.define("x-counter");
`,
    notes: [
      "Only when size matters most. jods/html is the default for people writing by hand.",
      "Make inputs, buttons and links in build(), which runs once. Made in render(), they lose their focus.",
      "Own UI state: state = store({ ... }). Plain fields are not reactive; use _x or #x for bookkeeping.",
      "Lists: topic jods/list. No SVG.",
    ],
  },
  "jods/list": {
    subpath: "jods/list",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";

const todos = store({ items: [{ id: 1, text: "Try jods" }] });

class TodoList extends JodsElement {
  ul = h("ul");

  build(root: ParentNode) {
    root.append(this.ul);
  }

  render({ ul }: TodoList) {
    reconcileList(
      ul,
      todos.items,
      item => item.id,
      (item, _index, li: HTMLLIElement = h("li")) => {
        li.textContent = item.text;
        return li;
      }
    );
  }
}
TodoList.define("todo-list");
`,
    notes: ["Only with jods/h or plain jods/element. In jods/html, write key=${id} on the row instead."],
  },
  hydrate: {
    subpath: "jods/html/hydrate",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html/hydrate";

const cart = store({ count: 0 });

// The server sent <cart-count><b>0</b></cart-count>
class CartCount extends JodsElement {
  render() {
    return html\`<b>\${cart.count}</b>\`;
  }
}
CartCount.define("cart-count");
`,
    notes: [
      "With html from jods/html/hydrate, the first drawing keeps the elements that the server sent: focus and typed text stay, and @click works at once.",
      "Elements and fixed texts have to be those of the template. If not, everything is drawn anew. Without HTML from a server, use jods/html: it is smaller.",
      "Is the HTML already right, and only parts of it change? Then change the existing elements in render(). No template is needed.",
      'With <template shadowrootmode="open">, add static shadow = true.',
    ],
  },
  history: {
    subpath: "jods/history",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

const note = store({ text: "" });
const noteHistory = history(note);

class NoteEditor extends JodsElement {
  render() {
    return html\`
      <textarea aria-label="Note" .value=\${note.text}
        @input=\${e => note.text = e.target.value}></textarea>
      <button ?disabled=\${!noteHistory.canUndo} @click=\${noteHistory.undo}>Undo</button>
      <button ?disabled=\${!noteHistory.canRedo} @click=\${noteHistory.redo}>Redo</button>
    \`;
  }
}
NoteEditor.define("note-editor");
`,
    notes: [
      "Typed text is one step, until a pause of a second or another change. Deleting or pasting begins a new step. For values that change by themselves, such as an answer that arrives in parts: { throttleMs: 300 }. Before jods 4.7, each letter is a step.",
      "One turn of writes is one step, also two writes in one click. Across turns, use { throttleMs }. Call h.flush() to end a step now.",
      "Each step keeps only what changed, not a full snapshot. No entries, getEntries(), or getCurrentIndex(). Use reactive currentIndex and length: `${h.currentIndex} / ${h.length}`; travelTo(h.length) is the latest. Put what should not be undone in another store.",
      "Replace a Date to record a step. An in-place Date mutation is unseen by the store; undo() keeps the same Date object, as with a Map. Added methods and computed stay; a replaced computed comes back on undo.",
      "With persist: call history() after persist(), or Undo removes what was loaded.",
      "Name it after its store: note, noteHistory.",
      "Before jods 4.6: back(), forward(), canBack and canForward, called in a function: @click=${() => noteHistory.back()}.",
    ],
  },
  persist: {
    subpath: "jods/persist/local",
    code: `import { store } from "jods";
import { persist } from "jods/persist/local";

type Todo = { text: string; done: boolean };

const todos = store({ items: [] as Todo[] });
persist(todos, "todos", {
  // When the shape changes: a new version, and migrate for what is saved in the old one.
  version: 2,
  migrate: old => ({ items: old.items.map((text: string) => ({ text, done: false })) }),
  validate: data => Array.isArray(data.items),
});
`,
    notes: [
      "Loads at once, then saves each change to localStorage.",
      "Without a second shape, leave version and migrate out. A new version without migrate starts fresh.",
      "When validate returns false, nothing is loaded, and the old data goes to todos.backup.",
      'Open tabs share the data. Leave out what belongs to one tab: exclude: ["openId"], or another store.',
      "Saved as JSON: a Date comes back as text.",
      'When a save fails, for example because the storage is full (from jods 4.8 on): onError: () => (page.warning = "Not saved").',
      "Until the tab closes: jods/persist/session. Much data: jods/persist/indexeddb. Server or encrypted: jods/persist.",
    ],
  },
  session: {
    subpath: "jods/persist/session",
    code: `import { store } from "jods";
import { persist } from "jods/persist/session";

const filters = store({ query: "", page: 1 });
persist(filters, "filters");
`,
    notes: ["Like jods/persist/local, but each tab has its own data until it closes. No validate. onError from jods 4.9 on: also when saved data cannot be loaded."],
  },
  indexeddb: {
    subpath: "jods/persist/indexeddb",
    code: `import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const drawings = store({ shapes: [] as { x: number; y: number }[] });
await persist(drawings, "drawings");
`,
    notes: [
      "For more than about 5 MB. Otherwise use jods/persist/local.",
      "Wait for it before you change the store: loading takes a moment. No validate. onError from jods 4.9 on: also when saved data cannot be loaded.",
    ],
  },
  filter: {
    subpath: "jods/persist/filter",
    code: `import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const saved = new Map<string, string>();
const storage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
};
const user = store({ name: "Ann", password: "" });
persist(storage, user, { key: "user", filter: filter({ denyList: ["password"] }) });
`,
    notes: [
      "Import filter from jods/persist/filter. denyList, allowList, sensitiveKeys and persistenceFilter on persist() throw, and nothing is saved.",
    ],
  },
  adapters: {
    subpath: "jods/persist",
    code: `import { store } from "jods";
import { persist } from "jods/persist";
import { createAPIStorage } from "jods/persist/adapters";

const settings = store({ theme: "light" });
persist(createAPIStorage("https://example.com/state"), settings, { key: "settings" });
`,
    notes: [
      "Only for a server, encrypted storage or a storage of your own. For localStorage, use jods/persist/local: smaller, and persist(store, key).",
      "Here the storage comes first.",
      'When loading or saving fails: onError: (error, operation) => ..., with "load" or "save". Without it, the console says so.',
      "Other adapters: createEncryptedStorage, createFallbackStorage, createIndexedDBStorage, createMemoryStorage.",
    ],
  },
  protect: {
    subpath: "jods/sync/protect",
    code: `import { store } from "jods";
import { sync } from "jods/sync";
import { protect } from "jods/sync/protect";

const user = store({ name: "Ann", token: "" });
const socket = new WebSocket("wss://example.com");
sync(socket, user, { protect: protect({ sensitiveKeys: ["token"] }) });
`,
    notes: [
      "Import protect from jods/sync/protect. sensitiveKeys, allowKeys and allowPaths on sync() throw, and nothing is sent.",
    ],
  },
  live: {
    subpath: "jods/live",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { saved, sync } from "jods/live";

type Todo = { id: string; text: string; done: boolean };

const list = store({ todos: [] as Todo[] });
const mine = history(list); // takes back only what this page did
sync(saved("list"), list); // on this device: after a reload, in other tabs, offline
const server = sync("/live", list); // everybody else

class SharedTodos extends JodsElement {
  add(event: SubmitEvent) {
    const form = event.target as HTMLFormElement;
    const text = String(new FormData(form).get("text"));
    list.todos.push({ id: crypto.randomUUID(), text, done: false });
    form.reset();
  }
  render() {
    return html\`
      <form @submit=\${this.add}><label>New todo <input name="text" required /></label></form>
      <ul>
        \${list.todos.map(todo => html\`<li key=\${todo.id}>
          <label><input type="checkbox" .checked=\${todo.done} @change=\${() => todo.done = !todo.done} />\${todo.text}</label>
        </li>\`)}
      </ul>
      <button ?disabled=\${!mine.canUndo} @click=\${mine.undo}>Undo</button>
      <p>\${server.open ? "Online" : "Offline"}\${server.waiting ? \`, \${server.waiting} not sent yet\` : ""}</p>
    \`;
  }
}
SharedTodos.define("shared-todos");
`,
    notes: [
      "The server is a few lines: topic live-server. Only for one device? Leave out the line with /live.",
      "Each row needs an id that nobody else can make: crypto.randomUUID(). Not length + 1, not nextId++.",
      "Two people change different fields: both stay. The same field: the later one. Texts in a list, such as tags or votes, count one by one.",
      "Not total++ for something that many people count: give each one a row, or a name in a list, and count those.",
      "Rows that move between columns: one list, and a field column. Not one list for each column.",
      "What only this page needs, such as a filter or the selected id: another store().",
      'It connects again by itself. If the page comes from another address: sync("ws://localhost:3000/live", list).',
    ],
  },
  "live-server": {
    subpath: "jods/live/server",
    code: `import { store } from "jods";
import { sync, type Link } from "jods/live";
import { file, serve } from "jods/live/server";

type Todo = { id: string; text: string; done: boolean };

const list = store({ todos: [] as Todo[] }); // the same first value as on the page
sync(file("list.jsonl"), list); // before the first page connects

// With ws from npm: new WebSocketServer({ server, path: "/live" }).on("connection", connect)
export function connect(socket: Link) {
  serve(socket, list, { canWrite: path => path[0] === "todos" });
}
`,
    notes: [
      'canWrite(path, value) is optional. What it refuses goes back on the page that did it. A row stands in path with its id: ["todos", "x7", "text"]. A deleted one has the value undefined. It has to answer at once: a Promise or an error counts as no.',
      'Say what is allowed, not what is forbidden. path[2] !== "locked" does not protect that field: somebody can send the whole row, and then path ends at its id.',
      "Whoever connects can read all of the store. So: one store for each board or room, and check who it is before serve().",
      "The server can change the store directly too, such as list.todos.push(todo). Every page sees it.",
    ],
  },
  sync: {
    subpath: "jods/sync",
    code: `import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ cards: [] as string[] });
const socket = new WebSocket("wss://example.com");
const stop = sync(socket, board, { throttleMs: 100 });
`,
    notes: [
      "Both sides follow each other. For one direction, use jods/stream.",
      'Between tabs, without a server: syncWithBroadcastChannel(board, "board"). Not needed with jods/persist/local, which shares its data between tabs.',
    ],
  },
  stream: {
    subpath: "jods/stream",
    code: `import { store } from "jods";
import { stream } from "jods/stream";

const chat = store({ messages: [] as { text: string }[] });
const stop = stream(new EventSource("/chat"), chat, {
  into: "messages",
  parseJson: true,
});
`,
    notes: [
      "Source: EventSource, WebSocket, BroadcastChannel, ReadableStream, an async iterable, or a function emit => stop.",
      "into: a list gets each event added, another value is replaced. For anything else: into: (event, chat) => { ... }.",
    ],
  },
  react: {
    subpath: "jods/react",
    code: `import { store } from "jods";
import { useJods } from "jods/react";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
`,
    notes: ["Read from useJods(), change the store itself."],
  },
  preact: {
    subpath: "jods/preact",
    code: `import { store } from "jods";
import { useJods } from "jods/preact";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
`,
    notes: ["Read from useJods(), change the store itself."],
  },
  "react-router": {
    subpath: "jods/react",
    code: `// app/routes/todos.tsx
import { useEffect } from "react";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { store } from "jods";
import { persist } from "jods/persist/local";
import { useJods } from "jods/react";
import { addTodo, getTodos } from "../db.server";

const draft = store({ text: "" });

export async function loader() {
  return { todos: await getTodos() };
}

export async function action({ request }: { request: Request }) {
  const form = await request.formData();
  const text = String(form.get("text") ?? "").trim();
  if (!text) return { error: "Write something first." };
  await addTodo(text);
  return { error: "" };
}

export default function Todos() {
  const { todos } = useLoaderData<typeof loader>();
  const { text } = useJods(draft);
  const result = useActionData<typeof action>();
  const saving = useNavigation().state !== "idle";

  useEffect(() => persist(draft, "todo-draft"), []);
  useEffect(() => {
    if (result && !result.error) draft.text = "";
  }, [result]);

  return (
    <>
      <ul>{todos.map((todo, index) => <li key={index}>{todo}</li>)}</ul>
      <Form method="post">
        <fieldset disabled={saving}>
          <input name="text" aria-label="Todo" value={text} onChange={event => draft.text = event.target.value} />
          <button>Add</button>
        </fieldset>
        {result?.error && <p role="alert">{result.error}</p>}
      </Form>
    </>
  );
}

// app/db.server.ts, your database
const todos: string[] = [];
export const getTodos = async () => todos;
export const addTodo = async (text: string) => {
  todos.push(text);
};
`,
    notes: [
      "Data from the server goes through loader and action, without jods. A store() holds what belongs to the browser: a draft, an open menu, a filter.",
      "Never write to a store in a loader, an action or a render: on the server, all visitors share it. Event handlers and effects run only in the browser.",
      "persist() goes in an effect, so that the first render is the same as on the server.",
      "In Remix 2, import from @remix-run/react. jods/react-router and jods/remix are gone since jods 5.0: https://jods.run/guides/remix-react-router",
    ],
  },
  zod: {
    subpath: "jods/zod",
    code: `import { json, store } from "jods";
import { j } from "jods/zod";

const Todo = j.object({ title: j.string().min(3), done: j.boolean() });
const todo = store<j.infer<typeof Todo>>({ title: "Learn jods", done: false });

const result = Todo.safeParse(json(todo));
if (!result.success) console.log(result.error.issues);
`,
    notes: [
      "j is Zod's z. Install zod too.",
      'Check saved data: persist(todo, "todo", { validate: data => Todo.safeParse(data).success }) from jods/persist/local.',
    ],
  },
} satisfies Record<string, Example>;

export type ExampleTopic = keyof typeof EXAMPLES;
export const EXAMPLE_TOPICS = Object.keys(EXAMPLES) as ExampleTopic[];

/** Other names for a topic. Any other subpath is its last part: jods/html is html. */
const ALIASES: Record<string, ExampleTopic> = {
  jods: "store",
  onUpdate: "subscribe",
  undo: "history",
  "jods/persist": "adapters",
  "jods/persist/local": "persist",
  "jods/persist/filter": "filter",
  "jods/sync/protect": "protect",
  "jods/live/server": "live-server",
  "jods/remix": "react-router",
  "static-props": "props",
  "static-styles": "styles",
  "static-hydrate": "hydrate",
  "jods/html/hydrate": "hydrate",
  context: "ancestor",
  "jods/context": "ancestor",
};

export function getJodsExample(
  input: { topic?: string; subpath?: string } = {}
) {
  const key = (input.topic || input.subpath || "app").trim();
  const topic = Object.hasOwn(ALIASES, key)
    ? ALIASES[key]
    : ((Object.hasOwn(EXAMPLES, key) ? key : key.replace(/^jods\/(persist\/)?/, "")) as ExampleTopic);
  if (!Object.hasOwn(EXAMPLES, topic)) {
    throw new Error(`Unknown topic "${key}". Use one of: ${EXAMPLE_TOPICS.join(", ")}.`);
  }
  const { subpath, code, notes }: Example = EXAMPLES[topic];
  return { version: JODS_VERSION, topic, subpath, code, notes };
}
