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
import { persist } from "jods/persist";

type Todo = { id: number; text: string; done: boolean };

const todos = store({
  items: [] as Todo[],
  left: computed((): number => todos.items.filter(t => !t.done).length),
});
persist(todos, "todos");
const todosHistory = history(todos);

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
      "persist(store, key) loads at once and saves by itself, undone changes too. Open tabs follow each other too. What should not be saved, or belongs to one tab, goes in another store. No options.",
      "Undo is .undo(), redo is .redo(). One turn is one step; `${h.currentIndex} / ${h.length}`; travelTo(h.length) is latest. Across turns, { throttleMs }.",
      "html: @event, .property (inputs, textarea, objects), ?attribute (on or off), attribute=${value}, key=${id} on a row's first element. Text is escaped. null and false show nothing. Return one template, never a bare list.",
      '@submit does not reload the page: no preventDefault(). Other buttons in a form need type="button".',
      'Edit form with Save: <form @submit=${e => { todo.text = e.target.elements.text.value; e.target.reset(); }}> with <input name="text" value=${todo.text}>. Not .value= here: each render would put the saved text back. A <textarea> takes value= too. As a component, with a key: <main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main> (before 5.0, key only works in its own html: ${html`<todo-edit key=...>`}). No copied draft.',
      "Props: static props = { todo: null as any }, render({ todo }: typeof TodoRow.props), and <todo-row .todo=${todo}>.",
      "Own UI: state = store({ open: false }). Plain fields not reactive (_x/#x). Share: import, prop, ancestor().",
      // Without this server, that page has no other topics: page.ts leaves these two notes out.
      'To tell people that nothing can be saved, for example because the storage is full: const device = persist(todos, "todos"), and in render() ${!device.open && html`<p>Not saved</p>`}. Without it, only the console says so. More: get_jods_example with topic persist. The same data for several people: topic live.',
      'Short forms. A component that only shows something needs no class: import { define } from "jods/element"; define("todo-count", () => html`${todos.items.length}`), with props define("todo-row", { todo: null as any }, ({ todo }) => html`...`). All elements of that name share the stores it reads. A part of a component can be a function too: const badge = user => html`<b>${user.name}</b>`, used as ${badge(user)}. Only if it is there: ${user.note && html`...`}, but count > 0 && ... for a number, because 0 shows. A form with several fields: Object.assign with FormData (topic edit). Several pages: one object with a view for each (topic pages). More: get_jods_example with a topic.',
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
    code: `import { flush, onUpdate, store } from "jods";

const counter = store({ count: 0 });
const stop = onUpdate(counter, () => console.log(counter.count)); // 0
counter.count++;
flush(); // 1. Without it, stop() comes first and nobody hears of the change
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
import { i18n } from "jods/i18n";

export const settings = store({ locale: "en" });
export const t = i18n(settings, {
  en: { cart: { items: { one: "{count} item", other: "{count} items" } } }, // the first one is used where a text is missing
  es: { cart: { items: { one: "{count} artículo", other: "{count} artículos" } } },
});

t("cart.items", { count: 2 }); // "2 items"
settings.locale = "es"; // everything that used t() is drawn again, once
t("cart.items", { count: 2 }); // "2 artículos"
`,
    notes: [
      'In an app, put each language into a JSON file: import en from "./locales/en.json", and es: () => import("./locales/es.json"). That one is loaded when somebody asks for it.',
      "Call t() in render(), so a change of settings.locale updates the component. In React and Preact, call useJods(settings) too. A component that reads something else of it reads locale with it: const { theme, locale } = useJods(settings).",
      'persist(settings, "settings") from jods/persist keeps the language. The texts are not in the store.',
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
      'The same without a class, for a component that only shows something: import { define } from "jods/element"; define("x-counter", () => html`...`). Its store is shared by all elements of that name. For state of one element, onconnect() or methods: a class.',
      "A part without its own state can be a function: const badge = user => html`<b>${user.name}</b>`, used as ${badge(user)}. It renders with the component that calls it.",
      "@event, .property (inputs, objects, lists), ?attribute (on or off), attribute=${value}.",
      "false removes an attribute. aria-expanded=${open} writes the words true and false.",
      "Only what changed is updated, so inputs keep their focus and text.",
      "State for one element only: state = store({ ... }) and render({ state }). Plain fields are not reactive; use _x or #x for bookkeeping.",
      "Timers and page events: start them in onconnect(), with { signal: this.signal } or a clean-up in ondisconnect().",
      'A keyboard shortcut must not run while someone types: if ((e.composedPath()[0] as Element).closest("input, textarea, select, [contenteditable]")) return. In a shadow root, e.target is not the field.',
    ],
  },
  web: {
    subpath: "jods/web",
    code: `import { define, html, store } from "jods/web";

type Item = { id: string; name: string; packed: boolean };
const bag = store({ items: [] as Item[] });
const left = () => bag.items.filter(item => !item.packed).length;

define("bag-item", { item: null as Item | null }, ({ item }) => html\`
  <label><input type="checkbox" .checked=\${item!.packed} @change=\${() => (item!.packed = !item!.packed)}> \${item!.name}</label>
\`);

define("my-bag", () => html\`
  <h1>\${left()} left to pack</h1>
  <button @click=\${() => bag.items.push({ id: crypto.randomUUID(), name: "Socks", packed: false })}>Socks</button>
  \${bag.items.map(item => html\`<bag-item key=\${item.id} .item=\${item}></bag-item>\`)}
\`);
`,
    notes: [
      "One import for a component file: everything from jods, jods/element and jods/html. The same functions, the same size.",
      "Saving and undo have their own entries: persist from jods/persist, history from jods/history.",
      "A component that only shows something is a function. State of one element, onconnect(), methods or a shadow root: class MyApp extends JodsElement, also from jods/web.",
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
      "value= sets the start value, so typed text stays when the component renders or its row moves. .value= would put the saved text back. A <textarea> takes value= too.",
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
      'The same card without a class: import { define } from "jods/element"; define("user-card", { user: null as User | null, size: 40 }, ({ user, size }) => html`...`).',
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
      "In a store that is saved or shared, Undo takes back only what was done on this page. What was loaded is no step, so the order of history() and persist() does not matter.",
      "Name it after its store: note, noteHistory.",
      "Before jods 4.6: back(), forward(), canBack and canForward, called in a function: @click=${() => noteHistory.back()}.",
    ],
  },
  persist: {
    subpath: "jods/persist",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { persist } from "jods/persist";

const settings = store({ theme: "light", size: 16 });
const device = persist(settings, "settings"); // the next line has what was saved

// When your code needs another shape: change the data here. Earlier, size was a text like "16px".
if (typeof settings.size === "string") settings.size = parseInt(settings.size);

// What should not be saved: a store of its own.
const view = store({ open: true });

class SettingsPanel extends JodsElement {
  render() {
    return html\`
      <details ?open=\${view.open} @toggle=\${e => view.open = e.target.open}>
        <summary>Settings</summary>
        <label>Size <input type="number" .value=\${settings.size} @input=\${e => settings.size = e.target.valueAsNumber} /></label>
        \${!device.open && html\`<p role="alert">Not saved on this device</p>\`}
      </details>
    \`;
  }
}
SettingsPanel.define("settings-panel");
`,
    notes: [
      "Loads at once, then saves each change to localStorage. Open tabs with the same name follow each other. No options.",
      "From the first change on, the whole store is saved. So a new start value in the code does not reach people who changed something before: keep texts and options of your code out of the store.",
      'Until the tab closes: persist(draft, "draft", sessionStorage).',
      'For a store that others change too, take persist and sync from "jods/live": topic live. The call stays the same. One store, one of the two.',
      "open is false while the storage is full or blocked. The page goes on, and the console says so.",
      "Saved as JSON under that name: a Date comes back as text, and a test can write localStorage.settings before the page opens. Not for passwords or tokens: every script on the page can read them.",
      'Signing out: localStorage.clear(), then location.reload(). Does the same click change data too, as app.user = null? Then flush() from jods before clear(), or everything is saved again. For other open tabs, once in the app: addEventListener("storage", e => e.key === null && location.reload()).',
      "What was saved is loaded as it is, also what jods 6 or an older version of the app saved under that name. If the page needs a list, say so right after persist(): if (!Array.isArray(notes.list)) notes.list = [].",
    ],
  },
  live: {
    subpath: "jods/live",
    code: `import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist, sync } from "jods/live";

type Todo = { id: string; text: string; done: boolean };

const list = store({ todos: [] as Todo[] });
const mine = history(list); // takes back only what this page did
persist(list, "list"); // on this device: after a reload, in other tabs, offline
const server = sync(list, "/live"); // everybody else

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
      "The server is a few lines: topic live-server. Only for one device? persist from jods/persist is much smaller: topic persist.",
      "Each row needs an id that nobody else can make: crypto.randomUUID(). Not length + 1, not nextId++. Browsers have randomUUID() on https and localhost. To try a phone at http://192.168...: Math.random().toString(36).slice(2).",
      "Two people change different fields: both stay. The same field: the later one. Texts in a list, such as tags or votes, count one by one.",
      "Not total++ for something that many people count: give each one a row, or a name in a list, and count those.",
      "Rows that move between columns: one list, and a field column. Not one list for each column.",
      "What only this page needs, such as a filter or the selected id: another store().",
      'It connects again by itself. If the page comes from another address: sync(list, "ws://localhost:3000/live").',
    ],
  },
  "live-server": {
    subpath: "jods/live/server",
    code: `import { store } from "jods";
import type { Link } from "jods/live";
import { persist, serve } from "jods/live/server";

type Todo = { id: string; text: string; done: boolean };

const list = store({ todos: [] as Todo[] }); // the same first value as on the page
persist(list, "list.jsonl"); // before the first page connects

// With ws from npm: new WebSocketServer({ server, path: "/live" }).on("connection", connect)
export function connect(socket: Link) {
  serve(list, socket, { canWrite: path => path[0] === "todos" });
}
`,
    notes: [
      'canWrite(path, value) is optional. What it refuses goes back on the page that did it. A row stands in path with its id: ["todos", "x7", "text"]. A deleted one has the value undefined. It has to answer at once: a Promise or an error counts as no.',
      'Say what is allowed, not what is forbidden. path[2] !== "locked" does not protect that field: somebody can send the whole row, and then path ends at its id.',
      "Whoever connects can read all of the store. So: one store for each board or room, and check who it is before serve().",
      "The server can change the store directly too, such as list.todos.push(todo). Every page sees it.",
      "It is one process that stays on, and its file is on a disk that stays (a volume). One server at a time for a file. If a change cannot be written it ends with an error, so let something start it again.",
      "Bun, Deno and Cloudflare have WebSockets of their own: https://jods.run/guides/save-and-share#where-it-runs",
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
import { persist } from "jods/persist";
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
      'Check what other people send, on your server: serve(board, socket, { canWrite: (path, value) => ... }) of jods/live/server. A new row comes whole, a changed field alone: Todo.shape[field].safeParse(value).success. https://jods.run/zod-integration',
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
  sync: "live",
  serve: "live-server",
  "jods/live/server": "live-server",
  // Gone since jods 7.0. Whoever asks for one gets what does it now.
  "jods/persist": "persist",
  "jods/persist/local": "persist",
  "jods/persist/session": "persist",
  "jods/persist/indexeddb": "persist",
  "jods/persist/adapters": "persist",
  "jods/persist/filter": "persist",
  "jods/sync": "live",
  "jods/sync/protect": "live-server",
  "jods/remix": "react-router",
  "static-props": "props",
  define: "html",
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
    : ((Object.hasOwn(EXAMPLES, key) ? key : key.replace(/^jods\//, "")) as ExampleTopic);
  if (!Object.hasOwn(EXAMPLES, topic)) {
    throw new Error(`Unknown topic "${key}". Use one of: ${EXAMPLE_TOPICS.join(", ")}.`);
  }
  const { subpath, code, notes }: Example = EXAMPLES[topic];
  return { version: JODS_VERSION, topic, subpath, code, notes };
}
