// Mistakes that are easy to make, each as a small edit of a solution: [file, old text, new text].
// prove.mjs checks that the tests in `fails` notice them.
export const broken = {
  "preact/packing": [
    {
      name: "other tabs are ignored",
      edits: [["state.ts", "items.value = load();", ""]],
      fails: ["shows changes from another tab", "typing goes on while another tab"],
    },
    {
      name: "a failed save is not caught, and comes before the page is updated",
      edits: [
        [
          "state.ts",
          `  items.value = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: the page goes on without saving.
  }`,
          `  localStorage.setItem(KEY, JSON.stringify(next));
  items.value = next;`,
        ],
      ],
      fails: ["still works when the storage is full"],
    },
    {
      name: "saved data is not checked, only parsed",
      edits: [["state.ts", "if (!Array.isArray(saved)) return [];", "return saved;"]],
      fails: ["saved list is changed"],
    },
    {
      name: "every letter of a name is a step for undo",
      edits: [["main.tsx", "setDraft(event.currentTarget.value)", "edit(item.id, { name: event.currentTarget.value })"]],
      fails: ["undoes a new name in one step"],
    },
    {
      name: "a moved row loses the focus",
      edits: [["main.tsx", "setTimeout(() => button.focus());", "void button;"]],
      fails: ["moves twice with the keyboard"],
    },
    {
      name: "a new change keeps what could be redone",
      edits: [
        ["state.ts", "past.value = [...past.value, items.value];\n  future.value = [];", "past.value = [...past.value, items.value];"],
      ],
      fails: ["enables undo and redo only when"],
    },
  ],
  "lit-html/packing": [
    {
      name: "no repaint after a change from another tab",
      edits: [["main.ts", "  state.items = load();\n  update();", "  state.items = load();"]],
      fails: ["shows changes from another tab"],
    },
    {
      name: "a failed save skips the repaint",
      edits: [
        ["main.ts", "    // Storage is full or blocked: the page goes on without saving.", "    return;"],
      ],
      fails: ["still works when the storage is full"],
    },
    {
      name: "the field is not emptied, because lit-html still knows it as empty",
      edits: [["main.ts", ".value=${live(state.text)}", ".value=${state.text}"]],
      fails: ["adds with the button and with Enter"],
    },
  ],
  "jods/packing": [
    {
      name: "moving is two steps for undo",
      edits: [
        ["state.ts", "  batch(list, () => {\n", "  ((_: unknown, run: () => void) => run())(batch, () => {\n"],
      ],
      fails: ["undoes and redoes adding and moving"],
    },
    {
      name: "saved data is not checked",
      edits: [["state.ts", "Array.isArray(data.items) && data.items.every(isItem)", "true || isItem(data)"]],
      fails: ["saved list is changed"],
    },
    {
      name: "the history starts before the saved list is loaded",
      edits: [
        ["state.ts", "export const listHistory = history(list, { maxEntries: 1000 });\n", ""],
        [
          "state.ts",
          'persist(list, "packing-list"',
          'export const listHistory = history(list, { maxEntries: 1000 });\npersist(list, "packing-list"',
        ],
      ],
      fails: ["undo after a reload does not empty the list"],
    },
  ],
  "preact/orders": [
    {
      name: "answers of older searches are not left out",
      edits: [
        ["state.ts", "      if (signal.aborted) return;\n      results.value = found;", "      results.value = found;"],
        ["state.ts", "    } catch {\n      if (signal.aborted) return;", "    } catch {"],
        ["state.ts", "    controller.abort();", "    void controller;"],
      ],
      fails: [
        "an older answer that comes late",
        "an older search that fails late",
        "after the field was emptied",
        "until the last search is answered",
      ],
    },
    {
      name: "the status of an answer is not checked",
      edits: [["state.ts", "if (!response.ok) {", "if (response.status === 0) {"]],
      fails: ["shows a failed search (with an error)", "a failed order loses nothing"],
    },
    {
      name: "an order can be sent twice",
      edits: [["state.ts", "    !sending.value &&\n", ""]],
      fails: ["sends an order only once"],
    },
    {
      name: "an empty quantity turns into 1",
      edits: [
        ["main.tsx", "value={text ?? line.quantity}", "value={line.quantity}"],
        ["main.tsx", "Math.max(0, ", "Math.max(1, "],
      ],
      fails: ["typing a quantity works"],
    },
    {
      name: "a failed order empties the form",
      edits: [
        ["state.ts", "    orderError.value = (error as Error).message;", "    orderError.value = (error as Error).message;\n    note.value = \"\";"],
      ],
      fails: ["a failed order loses nothing"],
    },
    {
      name: "the first failed stock update is the last one",
      edits: [
        ["state.ts", "setInterval(async () => {", "const polling = setInterval(async () => {"],
        ["state.ts", "    // Keep the last numbers and ask again next time.", "    clearInterval(polling);"],
      ],
      fails: ["keeps the last stock when an update fails"],
    },
  ],
  "jods/orders": [
    {
      name: "the list is drawn again with new elements, so a field loses the focus",
      edits: [["main.ts", ".value=${order.note}", "key=${shop.stock.p1} .value=${order.note}"],
        ["main.ts", "<textarea\n", "${[html`<textarea\n"],
        ["main.ts", "></textarea>", "></textarea>`]}"]],
      fails: ["typing a note goes on"],
    },
  ],
  "preact/timers": [
    {
      name: "counts ticks instead of looking at the clock",
      edits: [["state.ts", "  now.value = Date.now();\n  if (removed", "  now.value += 200;\n  if (removed"]],
      fails: ["shows the real time after the computer slept"],
    },
    {
      name: "the offer of an earlier remove ends that of a later one",
      edits: [
        ["state.ts", "until: Date.now() + 5000 };", "until: Infinity };\n  setTimeout(() => (removed.value = null), 5000);"],
      ],
      fails: ["counted from the last one"],
    },
    {
      name: "goes below zero",
      edits: [["state.ts", "Math.max(0, timer.endsAt - now.value)", "timer.endsAt - now.value"]],
      fails: ["is done at 0:00 while others go on"],
    },
    {
      name: "the rows are made again at each tick",
      edits: [["main.tsx", "<Row key={timer.id} timer={timer} />", "<Row key={timer.id + Math.random()} timer={timer} />"]],
      fails: ["a name can be changed while the timer runs", "a button keeps the focus"],
    },
    {
      name: "a removed timer comes back at the end",
      edits: [["state.ts", "toSpliced(removed.value.at, 0,", "toSpliced(Infinity, 0,"]],
      fails: ["brings a removed timer back"],
    },
  ],
  "preact/packing-followup": [
    {
      name: "a move under the filter goes past a hidden thing only",
      edits: [["state.ts", "const other = visible.value[visible.value.findIndex(", "const other = items.value[items.value.findIndex("]],
      fails: ["moves past hidden things"],
    },
    {
      name: "the warning stays when saving works again",
      edits: [["state.ts", "    saveFailed.value = false;\n", ""]],
      fails: ["says when saving fails, until it works again"],
    },
  ],
  "jods/packing-followup": [
    {
      name: "the filter is saved and undone with the list",
      edits: [
        ["state.ts", "store({ items: [] as Item[] })", "store({ items: [] as Item[], onlyLeft: false })"],
        ["state.ts", "if (isList(data)) list.items = data.items;", "if (isList(data)) Object.assign(list, data);"],
        ["state.ts", "  page.onlyLeft ?", "  list.onlyLeft ?"],
        ["main.ts", ".checked=${page.onlyLeft}", ".checked=${list.onlyLeft}"],
        ["main.ts", "(page.onlyLeft = !page.onlyLeft)", "(list.onlyLeft = !list.onlyLeft)"],
        ["main.ts", "  add, left, listHistory,", "  add, left, list, listHistory,"],
      ],
      fails: ["the filter is for this tab only"],
    },
  ],
  "preact/orders-followup": [
    {
      name: "a late page is added to a new search",
      edits: [
        ["state.ts", "const found = await getPage(query.value.trim(), pages + 1, signal);\n    if (signal.aborted) return;", "const found = await getPage(query.value.trim(), pages + 1, new AbortController().signal);"],
      ],
      fails: ["a late next page does not mix"],
    },
  ],
  "preact/timers-followup": [
    {
      name: "resume all also starts timers that were paused before",
      edits: [["state.ts", "      return timer.held ?", "      return timer.endsAt === null ?"]],
      fails: ["pauses all, and resumes only those"],
    },
  ],
};
