// Mistakes that are easy to make, each as a small edit of a solution: [file, old text, new text].
// prove.mjs checks that the tests in `fails` notice them.
export const broken = {
  "preact/packing": [
    {
      name: "other tabs are ignored",
      edits: [["state.ts", "items.value = load();", "void load();"]],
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
      fails: ["saved list is damaged"],
    },
    {
      name: "every letter of a name is a step for undo",
      edits: [["main.tsx", "setDraft(event.currentTarget.value)", "edit(item.id, { name: event.currentTarget.value })"]],
      fails: ["undoes a new name in one step"],
    },
    {
      name: "a new change keeps what could be redone",
      edits: [
        ["state.ts", "past.value = [...past.value, items.value];\n  future.value = [];", "past.value = [...past.value, items.value];"],
      ],
      fails: ["enables undo and redo only when"],
    },
    {
      name: "what is packed is not saved",
      edits: [["state.ts", "JSON.stringify(next)", "JSON.stringify(next.map((item) => ({ ...item, packed: false })))"]],
      fails: ["keeps list, order, names and packed after a reload", "keeps a change made right before the reload"],
    },
    {
      name: "a change is saved only a third of a second later",
      edits: [
        [
          "state.ts",
          "    localStorage.setItem(KEY, JSON.stringify(next));",
          "    setTimeout(() => localStorage.setItem(KEY, JSON.stringify(items.value)), 300);",
        ],
      ],
      fails: ["keeps a change made right before the reload"],
    },
  ],
  "lit-html/packing": [
    {
      name: "a moved row loses the focus",
      edits: [["main.ts", "  button.focus(); // a row that moves in the page loses it", "  void button;"]],
      fails: ["moves twice with the keyboard"],
    },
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
      fails: ["saved list is damaged"],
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
      name: "after a failed search, nothing can be tried again",
      edits: [["state.ts", "  attempt.value; // a retry searches again\n", ""]],
      fails: ["shows a failed search (with an error)", "shows a failed search (offline)"],
    },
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
      fails: ["a failed order loses nothing"],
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
  "plain/camp": [
    {
      name: "the activities are made again at each digit of the age, so 1 on the way to 10 clears the choice",
      edits: [["main.ts", '  if (id === "activity" &&', '  if (id === "age") offerActivities();\n  if (id === "activity" &&']],
      fails: ["an activity that is for the new age too"],
    },
    {
      name: "a phone number that is hidden is sent all the same",
      edits: [["main.ts", '...(radio("by") === "phone" ? { phone', '...(text("phone") ? { phone']],
      fails: ["a phone number that is not wanted any more"],
    },
    {
      name: "a field that the server names is not looked at",
      edits: [["main.ts", "      if (check) {", "      if (check && !body) {"]],
      fails: ["goes to the field that the server names"],
    },
  ],
  "react/camp": [
    {
      name: "an activity that is not possible any more is only gone from the list",
      edits: [["main.tsx", "    if (step === 0 && !isPossible(answers.activity, answers.age)) set({ activity: \"\", canSwim: false });\n", ""]],
      fails: ["an activity that is not for the new age"],
    },
    {
      name: "the next step shows its messages at once",
      edits: [
        ["main.tsx", "    setStep(to);\n    setTried(false);", "    setStep(to);"],
      ],
      fails: ["stays at a step with wrong fields"],
    },
    {
      name: "the form can be sent twice",
      edits: [
        ["main.tsx", "if (!sending) void send();", "void send();"],
        ["main.tsx", "<button disabled={sending}>", "<button>"],
      ],
      fails: ["sends the form only once"],
    },
  ],
  "plain/repairs": [
    {
      name: "answers for an earlier choice are not thrown away",
      edits: [["main.ts", "  choice++;\n", ""]],
      fails: ["an answer for an earlier choice", "a failure for an earlier choice"],
    },
    {
      name: "a refused change is not taken back",
      edits: [["main.ts", "      failed();\n", "      void failed;\n"]],
      fails: ["takes a refused change back"],
    },
    {
      name: "Try again always starts with the first requests",
      edits: [["main.ts", 'again.addEventListener("click", load);', 'again.addEventListener("click", restart);']],
      fails: ["keeps the list when loading more fails"],
    },
  ],
  "react/repairs": [
    {
      name: "gives up after the first failure",
      edits: [["main.tsx", "attempt: state.attempt + 1", "attempt: 4"]],
      fails: ["tries again by itself, twice"],
    },
    {
      name: "the answer of the server replaces the whole request, also the note that is being typed",
      edits: [["main.tsx", "    setSaving(false);\n", "    setSaving(false);\n    setNote(saved.current);\n"]],
      fails: ["typing a note goes on"],
    },
    {
      name: "a note is saved whenever the field is left",
      edits: [["main.tsx", "    if (note === before) return;\n", ""]],
      fails: ["saves a note with Enter and when leaving"],
    },
  ],
  "plain/bikes": [
    {
      name: "each digit of a price is a step for Back",
      edits: [["main.ts", 'typing ? "replace" : "push"', '"push"']],
      fails: ["typing a price is one step"],
    },
    {
      name: "a new size stays on the page of the old list",
      edits: [["main.ts", "map((box) => box.value), page: 1 }", "map((box) => box.value) }"]],
      fails: ["is at page 1 after each choice"],
    },
    {
      name: "links cannot be opened in a new tab",
      edits: [["main.ts", "if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;", "if (!link) return;"]],
      fails: ["a bike can be opened in a new tab"],
    },
  ],
  "react/bikes": [
    {
      name: "the page does not follow Back and Forward",
      edits: [["main.tsx", "  typing = false;\n  tell();\n});", "  typing = false;\n});"]],
      fails: ["Back and Forward go through", "shows one bike, and Back"],
    },
    {
      name: "a page that is too high shows an empty list",
      edits: [["main.tsx", "Math.min(wanted, pages)", "wanted"]],
      fails: ["opens links with mistakes"],
    },
    {
      name: "the title of the tab stays the name of the bike",
      edits: [["main.tsx", '    document.title = "Bikes";\n', ""], ["main.tsx", 'document.title = bike ? bike.name : "Bikes";', "if (bike) document.title = bike.name;"]],
      fails: ["the title of the tab"],
    },
  ],
  "plain/concert": [
    {
      name: "a handle that moves in the page loses the focus",
      edits: [["main.ts", "    handle.focus(); // an element that moves in the page loses it\n", ""]],
      fails: ["moves a piece with the keyboard"],
    },
    {
      name: "a title typed in the timetable is kept, but the list is not drawn again",
      edits: [["main.ts", "change({ title: otherTitle.value })", "(piece.title = otherTitle.value)"]],
      fails: ["a title typed in the timetable"],
    },
    {
      name: "an empty field for the minutes is not a number",
      edits: [["main.ts", "Number(minutes.value) || 0", "parseInt(minutes.value)"]],
      fails: ["typing the minutes works"],
    },
  ],
  "react/concert": [
    {
      name: "the rows of the timetable are known by their title, so typing makes a new one",
      edits: [["main.tsx", "<tr key={id}>", "<tr key={title + at}>"]],
      fails: ["a title typed in the timetable"],
    },
    {
      name: "Escape drops the piece where it is",
      edits: [["main.tsx", "      setPieces(moved(pieces, at, picked.from));\n", ""]],
      fails: ["Escape puts the piece back"],
    },
    {
      name: "the hours go on after midnight",
      edits: [["main.tsx", "Math.floor(minutes / 60) % 24", "Math.floor(minutes / 60)"]],
      fails: ["also past midnight"],
    },
  ],
  "react/expenses": [
    {
      name: "messages are there from the start",
      edits: [["main.tsx", "(left.has(key) && wrong[key])", "wrong[key]"]],
      fails: ["not before"],
    },
    {
      name: "a reason is sent that is not asked for any more",
      edits: [["main.tsx", "...(needsReason ? { reason", "...(reason ? { reason"]],
      fails: ["sends nothing that is not on the page any more"],
    },
    {
      name: "what the server says stays after a change",
      edits: [["main.tsx", "      setRefused(({ [key]: _, ...others }) => others);\n", ""]],
      fails: ["shows what the server says at each field"],
    },
  ],
  "jods/expenses": [
    {
      name: "the focus goes to the last field that is wrong",
      edits: [["claim.ts", "return wrong[0]", "return wrong.at(-1)"]],
      fails: ["goes to the first field"],
    },
    {
      name: "only the first text of the server is shown",
      edits: [["claim.ts", "`${field} ${ids[expense]}`] = text;", "`${field} ${ids[expense]}`] = text;\n      break;"]],
      fails: ["shows what the server says at each field"],
    },
    {
      name: "the button works while the claim is being sent",
      edits: [["main.ts", "<button ?disabled=${page.sending}>", "<button>"]],
      fails: ["sends the claim only once"],
    },
  ],
  "lit-html/pocket": [
    {
      name: "what was taken over is saved only after the first change",
      edits: [["main.ts", "save(); // The ids of the children must stay the same from now on.\n", ""]],
      fails: ["also if nothing was changed"],
    },
    {
      name: "a form keeps what was typed at another address",
      edits: [["main.ts", "  render(nothing, app); // so that a form never keeps what was typed for another one\n", ""]],
      fails: ["an address leads from one child to another"],
    },
    {
      name: "the form stays in the history",
      edits: [["main.ts", "location.replace(`#/child/${child.id}`)", "(location.hash = `#/child/${child.id}`)"]],
      fails: ["Back does not lead to a form that is done"],
    },
  ],
  "jods/pocket": [
    {
      name: "the oldest entry of the old page comes first",
      edits: [["family.ts", "\n        .reverse()", ""]],
      fails: ["takes over what the old page has saved"],
    },
    {
      name: "the new page saves where the old one does",
      edits: [["family.ts", '"pocket-money-by-id"', '"pocket-money"']],
      fails: ["leaves what the old page has saved as it is"],
    },
    {
      name: "one form for all addresses",
      edits: [["main.ts", "<entry-form key=${path}", "<entry-form"]],
      fails: ["an address leads from one child to another"],
    },
  ],
  "react/prices": [
    {
      name: "the percent are only for the parts on the screen",
      edits: [["main.tsx", "for (const part of found) withPrice", "for (const part of visible) withPrice"]],
      fails: ["changes and resets all 4800 prices"],
    },
    {
      name: "the percent start from the old price",
      edits: [["main.tsx", "(prices.get(part.id) ?? part.price) * factor", "part.price * factor"]],
      fails: ["starts from the price of now"],
    },
    {
      name: "the list stays where it is after another search",
      edits: [["main.tsx", "    box.current!.scrollTop = 0;\n    setTop(0);\n", ""]],
      fails: ["starts at the top again"],
    },
  ],
  "jods/prices": [
    {
      name: "big letters find nothing",
      edits: [["main.ts", "filter.search.toLowerCase()", "filter.search"]],
      fails: ["finds parts with all words"],
    },
    {
      name: "a price counts while it is typed",
      edits: [["main.ts", "@input=${(event: Event) => (this.state.draft = value(event))}", "@input=${(event: Event) => (row.price = Math.round(Number(value(event)) * 100))}"]],
      fails: ["not while typing"],
    },
    {
      name: '"Reset all" is only for the parts that are found',
      edits: [["main.ts", "for (const row of shop.rows) row.price", "for (const row of found()) row.price"]],
      fails: ["also resets what is not found now"],
    },
  ],
  "react/sketch": [
    {
      name: "drawing ends at the edge of the paper",
      edits: [["main.tsx", "    event.currentTarget.setPointerCapture(event.pointerId);\n", ""]],
      fails: ["releasing the button outside"],
    },
    {
      name: "what was undone can come back after something new",
      edits: [["main.tsx", "now: action.shapes, future: [] }", "now: action.shapes, future }"]],
      fails: ["something new ends what could be redone"],
    },
    {
      name: "the place is wrong when the page is scrolled",
      edits: [["main.tsx", "event.clientY - box.y", "event.pageY - box.y"]],
      fails: ["when the page is scrolled"],
    },
  ],
  "jods/sketch": [
    {
      name: "a line goes through all places of the mouse",
      edits: [["main.ts", '    if (tool !== "Pen") points.length = 1;\n', ""]],
      fails: ["a line is straight"],
    },
    {
      name: "a width is for everything on the paper",
      edits: [["main.ts", "context.lineWidth = width;", "context.lineWidth = widths[choice.width];"]],
      fails: ["a width is for what is drawn next"],
    },
    {
      name: "Escape keeps what is being drawn",
      edits: [["main.ts", "this.finish(false)", "this.finish(true)"]],
      fails: ["Escape gives up"],
    },
  ],
};
