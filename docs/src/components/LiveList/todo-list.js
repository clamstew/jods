import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { list, listHistory } from "./list.js";

/** The list and, in each row, the part of the store behind it. */
class TodoList extends JodsElement {
  /** The texts in the visitor's language. Set by LiveList.tsx. */
  words = {};

  connectedCallback() {
    super.connectedCallback();
    // Nothing has changed yet, so these lines do not light up.
    this.querySelectorAll("samp").forEach((line) => line.setAttribute("data-first", ""));
  }

  add = (event) => {
    event.preventDefault();
    const input = event.target.elements.text;
    const text = input.value.trim();
    if (text) list.todos.push({ text, done: false });
    input.value = "";
  };

  remove(todo) {
    list.todos.splice(list.todos.indexOf(todo), 1);
    // The pressed button is gone, so the focus goes to the one that brings it back.
    this.querySelector("[data-undo]").focus();
  }

  render() {
    const { words } = this;
    return html`
      <ul>
        ${list.todos.map((todo, index) => this.row(todo, index))}
      </ul>
      <div class="total">
        <p role="status">${words.left.replace("{n}", list.left)}</p>
        ${lit(`left: ${list.left}`)}
      </div>
      <div class="bar">
        <form @submit=${this.add}>
          <input name="text" maxlength="40" autocomplete="off" aria-label=${words.new} placeholder=${words.new} />
          <button>${words.add}</button>
        </form>
        <button data-undo aria-disabled=${String(!listHistory.canBack)} @click=${() => listHistory.back()}>${words.undo}</button>
        <button aria-disabled=${String(!listHistory.canForward)} @click=${() => listHistory.forward()}>${words.redo}</button>
      </div>
    `;
  }

  row(todo, index) {
    const { text, done } = todo;
    const twins = list.todos.slice(0, index).filter((other) => other.text === text).length;
    return html`<li key=${`${text} ${twins}`}>
      <label>
        <input type="checkbox" .checked=${done} @change=${() => (todo.done = !todo.done)} />
        <span>${text}</span>
      </label>
      <button aria-label=${this.words.remove.replace("{text}", () => text)} @click=${() => this.remove(todo)}>×</button>
      ${lit(`{ text: ${JSON.stringify(text)}, done: ${done} }`)}
    </li>`;
  }
}

/** The line is its own key: a changed line is a new element, and new elements light up (CSS). */
const lit = (line) => [html`<samp key=${line}><span>${line}</span></samp>`];

TodoList.define("todo-list");
