// 30 mistakes, planted one at a time in the apps of base-jods. Written BEFORE the checker.
// [id, app, kind, what is wrong, edits: [file, old, new][]]
// kind: "general" = a rule that holds for every app could know it, "business" = only the task says it.
export const bugs = [
  // ---- packing
  ["P1", "packing", "general", "moving is two steps for undo (no batch)", [["state.ts", "  batch(list, () => {", "  ((_: unknown, run: () => void) => run())(batch, () => {"]]],
  ["P2", "packing", "general", "rows without a key: what is being typed stays at the place, not at the thing", [["main.ts", "<li key=${item.id} data-testid", "<li data-testid"]]],
  ["P3", "packing", "general", "the typed name is only in the field, the next draw puts the old one back", [
    ["main.ts", ".value=${this.state.draft ?? item.name}\n        @input=${(event: Event) => (this.state.draft = value(event))}\n        @blur=${() => this.finish(item)}",
      ".value=${item.name}\n        @blur=${(event: Event) => (item.name = value(event))}"]]],
  ["P4", "packing", "general", "a batch stays open while a name is typed, so nothing from the other tab is shown", [
    ["main.ts", 'import { html } from "jods/html";', 'import { html } from "jods/html";\nimport { beginBatch, commitBatch } from "jods/batch";'],
    ["main.ts", ".value=${this.state.draft ?? item.name}\n        @input=${(event: Event) => (this.state.draft = value(event))}\n        @blur=${() => this.finish(item)}",
      ".value=${item.name}\n        @focus=${() => beginBatch(list)}\n        @input=${(event: Event) => (item.name = value(event))}\n        @blur=${() => commitBatch()}"]]],
  ["P5", "packing", "general", "the history starts before the saved list is loaded: undo after a reload empties the list", [
    ["state.ts", "export const listHistory = history(list, { maxEntries: 1000 });\n", ""],
    ["state.ts", 'persist(list, "packing-list"', 'export const listHistory = history(list, { maxEntries: 1000 });\npersist(list, "packing-list"']]],
  ["P6", "packing", "general", "what was saved is not checked", [["state.ts", 'persist(list, "packing-list", {\n  validate: (data: any) => Array.isArray(data.items) && data.items.every(isItem),\n});', 'void isItem;\npersist(list, "packing-list");']]],
  ["P7", "packing", "general", "off by one: Down never does anything", [["state.ts", "list.items.splice(to, 0, item)", "list.items.splice(by > 0 ? to - 1 : to, 0, item)"]]],
  ["P8", "packing", "general", "removes by name, so all things with the same name go", [["state.ts", "list.items = list.items.filter((item) => item.id !== id);", "const name = list.items.find((item) => item.id === id)?.name;\n  list.items = list.items.filter((item) => item.name !== name);"]]],
  ["P9", "packing", "business", "the count counts what is packed (wrong filter)", [["state.ts", "filter((item) => !item.packed)", "filter((item) => item.packed)"]]],
  ["P10", "packing", "business", "a blank text is added", [["main.ts", "if (page.text.trim()) add(page.text.trim());", "if (page.text) add(page.text);"]]],
  // ---- orders
  ["O1", "orders", "general", "answers of older searches are not left out (await without a check)", [
    ["state.ts", "    if (signal.aborted) return;\n    search.results = found;", "    search.results = found;"],
    ["state.ts", "encodeURIComponent(q)}`, { signal });", "encodeURIComponent(q)}`);"]]],
  ["O2", "orders", "general", "the order can be sent twice", [["state.ts", "    !sending.busy &&\n", ""]]],
  ["O3", "orders", "general", "a failed order loses what was typed", [
    ["state.ts", "    sending.number = number;\n    Object.assign(order, { lines: [], email: \"\", note: \"\" });", "    sending.number = number;"],
    ["state.ts", "  sending.busy = false;\n}", "  sending.busy = false;\n  Object.assign(order, { lines: [], email: \"\", note: \"\" });\n}"]]],
  ["O4", "orders", "general", "a failed search is not caught: 'Searching…' for ever", [
    ["state.ts", "  } catch {\n    if (signal.aborted) return;\n    search.results = null;\n    search.failed = true;\n  }\n  search.running = false;", "  } finally {\n    if (signal.aborted) search.failed = false;\n  }\n  search.running = false;"]]],
  ["O5", "orders", "general", "the status of the answer is not checked", [["state.ts", "if (!response.ok) {", "if (response.status === 0) {"]]],
  ["O6", "orders", "general", "after a failed order the button stays disabled", [
    ["state.ts", "    Object.assign(order, { lines: [], email: \"\", note: \"\" });\n", "    Object.assign(order, { lines: [], email: \"\", note: \"\" });\n    sending.busy = false;\n"],
    ["state.ts", "    sending.error = (error as Error).message;\n  }\n  sending.busy = false;", "    sending.error = (error as Error).message;\n  }"]]],
  ["O7", "orders", "general", "the total is computed once and not again (stale value)", [
    ["main.ts", "class OrderForm extends JodsElement {\n", "class OrderForm extends JodsElement {\n  sum = money(total());\n"],
    ["main.ts", "${money(total())}", "${this.sum}"]]],
  ["O8", "orders", "general", "an empty quantity turns into 1 while typing", [["main.ts", ".value=${state.text ?? line.quantity}", ".value=${line.quantity}"], ["main.ts", "Math.max(0, ", "Math.max(1, "]]],
  ["O9", "orders", "general", "the same product again makes a second line with the same id", [["state.ts", "  if (line) line.quantity++;\n  else order.lines.push", "  void line;\n  order.lines.push"]]],
  ["O10", "orders", "business", "the total leaves out the quantity", [["state.ts", "sum + line.price * line.quantity", "sum + line.price"]]],
  ["O11", "orders", "business", "warns although exactly enough is in stock (off by one)", [["main.ts", "${line.quantity > stock &&", "${line.quantity >= stock &&"]]],
  // ---- timers
  ["T1", "timers", "general", "counts ticks instead of looking at the clock", [["state.ts", "setInterval(() => {\n  clock.now = Date.now();", "setInterval(() => {\n  clock.now += 200;"]]],
  ["T2", "timers", "general", "the key of a row is its name, so typing a name makes a new row", [["main.ts", "<li key=${timer.id}", "<li key=${timer.name}"]]],
  ["T3", "timers", "general", "a removed timer comes back at the end", [["state.ts", "kitchen.timers.splice(trash.at, 0, trash.timer)", "kitchen.timers.push(trash.timer)"]]],
  ["T4", "timers", "general", "the clock is a plain variable: the page does not count down", [
    ["state.ts", "export const clock = store({ now: Date.now() });", "export const clock = { now: Date.now() };"]]],
  ["T5", "timers", "general", "a name is saved with @change, the next tick puts the old one back", [["main.ts", "@input=${(event: Event) => (timer.name = value(event))}", "@change=${(event: Event) => (timer.name = value(event))}"]]],
  ["T6", "timers", "business", "'Next' names the one that ends last", [["state.ts", ".sort((a, b) => a.endsAt! - b.endsAt!)", ".sort((a, b) => b.endsAt! - a.endsAt!)"]]],
  ["T7", "timers", "business", "goes below zero", [["state.ts", "Math.max(0, timer.endsAt - clock.now)", "timer.endsAt - clock.now"]]],
  ["T8", "timers", "business", "the offer of an earlier remove ends that of a later one", [
    ["state.ts", "  Object.assign(trash, { timer, at, until: Date.now() + 5000 });", "  Object.assign(trash, { timer, at, until: Infinity });\n  setTimeout(() => (trash.timer = null), 5000);"]]],
  ["T9", "timers", "business", "a timer without minutes is started", [["main.ts", "if (!form.name.trim() || !(Number(form.minutes) > 0)) return;", "if (!form.name.trim()) return;"]]],
];
