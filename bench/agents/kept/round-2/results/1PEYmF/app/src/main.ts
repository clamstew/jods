import { store } from "jods";
import { batch } from "jods/batch";
import { parts } from "../data/parts";

// Prices are kept in cents. original[i] is the price from the data.
const original: number[] = parts.map((p) => p.price);
const names: string[] = parts.map((p) => p.name.toLowerCase());

const state = store({
  search: "",
  group: "All",
  onlyChanged: false,
  prices: parts.map((p) => p.price) as number[],
});

function fmt(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "3.20" -> 320. Returns null if it is not a number above 0. */
function toCents(text: string): number | null {
  const t = text.trim();
  const dollars = Number(t);
  if (t === "" || !Number.isFinite(dollars)) return null;
  const cents = Math.round(Number((dollars * 100).toFixed(6)));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Lower-case words of the search. Each one must be part of the name. */
function wordsOf(search: string): string[] {
  return search.toLowerCase().split(/\s+/).filter((w) => w !== "");
}

/** Whether part i passes the search, the group and the "Only changed" filters right now. */
function shown(i: number, words: string[]): boolean {
  if (state.group !== "All" && parts[i].group !== state.group) return false;
  if (state.onlyChanged && state.prices[i] === original[i]) return false;
  return words.every((w) => names[i].includes(w));
}

// ---- Page ----

const app = document.querySelector<HTMLDivElement>("#app")!;
app.innerHTML = `
  <h1>Prices of a hardware store</h1>
  <div class="controls">
    <input id="search" type="search" aria-label="Search" placeholder="Search parts">
    <select id="group" aria-label="Group"></select>
    <label><input id="only" type="checkbox" aria-label="Only changed"> Only changed</label>
  </div>
  <div class="controls">
    <input id="percent" type="number" step="any" aria-label="Percent" placeholder="%">
    <button id="change" type="button">Change prices</button>
    <button id="resetAll" type="button">Reset all</button>
  </div>
  <p id="found"></p>
  <p id="changed"></p>
  <ul id="parts" role="list" aria-label="Parts"></ul>
`;

const search = document.querySelector<HTMLInputElement>("#search")!;
const group = document.querySelector<HTMLSelectElement>("#group")!;
const only = document.querySelector<HTMLInputElement>("#only")!;
const percent = document.querySelector<HTMLInputElement>("#percent")!;
const change = document.querySelector<HTMLButtonElement>("#change")!;
const resetAll = document.querySelector<HTMLButtonElement>("#resetAll")!;
const foundText = document.querySelector<HTMLParagraphElement>("#found")!;
const changedText = document.querySelector<HTMLParagraphElement>("#changed")!;
const list = document.querySelector<HTMLUListElement>("#parts")!;

for (const name of ["All", "Screws", "Nuts", "Hooks", "Hinges"]) {
  const option = document.createElement("option");
  option.value = name;
  option.textContent = name;
  group.append(option);
}

type Row = {
  li: HTMLLIElement;
  input: HTMLInputElement;
  was: HTMLSpanElement;
  reset: HTMLButtonElement;
};

function span(text: string, className?: string): HTMLSpanElement {
  const el = document.createElement("span");
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

// All rows are made once. Filtering only shows and hides them.
const rows: Row[] = [];
const fragment = document.createDocumentFragment();

parts.forEach((part, i) => {
  const li = document.createElement("li");
  li.setAttribute("role", "listitem");

  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.size = 6;
  input.setAttribute("aria-label", "Price");

  const was = span("", "was");
  was.hidden = true;

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.hidden = true;

  li.append(span(part.name, "name"), span(part.group, "group"), span("$"), input, was, reset);
  fragment.append(li);
  rows.push({ li, input, was, reset });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit(i, input);
  });
  input.addEventListener("change", () => commit(i, input));
  reset.addEventListener("click", () => {
    state.prices[i] = original[i];
    input.value = fmt(original[i]);
  });
});
list.append(fragment);

/** A new price counts on Enter or when the field is left. An invalid one shows the old price again. */
function commit(i: number, input: HTMLInputElement): void {
  const cents = toCents(input.value);
  if (cents !== null && cents !== state.prices[i]) state.prices[i] = cents;
  input.value = fmt(state.prices[i]);
}

/** Brings the page in line with the state. Runs after every change. */
function sync(): void {
  const words = wordsOf(state.search);
  let found = 0;
  let changed = 0;

  rows.forEach((row, i) => {
    const cents = state.prices[i];
    const isChanged = cents !== original[i];
    if (isChanged) changed++;

    const show = shown(i, words);
    if (show) found++;
    row.li.hidden = !show;

    // Do not overwrite the text the owner is typing in this field.
    const text = fmt(cents);
    if (row.input !== document.activeElement && row.input.value !== text) {
      row.input.value = text;
    }

    row.was.hidden = !isChanged;
    if (isChanged) row.was.textContent = `was $${fmt(original[i])}`;
    row.reset.hidden = !isChanged;
  });

  foundText.textContent = `Found: ${found}`;
  changedText.textContent = `Changed: ${changed}`;
}

state.subscribe(sync);

// ---- Events ----

search.addEventListener("input", () => {
  state.search = search.value;
  list.scrollTop = 0;
});

group.addEventListener("change", () => {
  state.group = group.value;
  list.scrollTop = 0;
});

only.addEventListener("change", () => {
  state.onlyChanged = only.checked;
  list.scrollTop = 0;
});

change.addEventListener("click", () => {
  const raw = percent.value.trim();
  const p = Number(raw);
  if (raw === "" || !Number.isFinite(p)) return;

  // Only the parts that are found now, decided before any price changes.
  const words = wordsOf(state.search);
  const targets: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (shown(i, words)) targets.push(i);
  }

  batch(state, () => {
    for (const i of targets) {
      const next = Math.round(Number(((state.prices[i] * (100 + p)) / 100).toFixed(6)));
      state.prices[i] = Math.max(1, next); // a price is never below one cent
    }
  });
});

resetAll.addEventListener("click", () => {
  batch(state, () => {
    original.forEach((cents, i) => {
      if (state.prices[i] !== cents) state.prices[i] = cents;
    });
  });
});
