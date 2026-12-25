// The planted bugs, and for each app the edits that plant them.

/** `text` is what the judge gets. It names no library and no code. `test` is the hidden test that fails. */
export const bugs = {
  orders: {
    "poll-stops": {
      text: "After one failed request for the stock numbers, the page never asks for them again, so the stock on the page stays old.",
      test: "keeps the last stock when an update fails, and asks again",
    },
    "stale-warning": {
      text: "The warning in the basket compares the quantity with the stock from the time when the product was added (or found), not with the latest stock. So it is missing or wrong after the stock has changed.",
      test: "updates the stock, and warns in the basket [repaint]",
    },
    "sent-twice": {
      text: "Nothing stops a second click on the send button (or a second submit) while an order is being sent, so the same order can be sent twice.",
      test: "sends an order only once",
    },
  },
  timers: {
    "next-paused": {
      text: "The line about the next timer also counts paused timers, so it can name a timer that is not running, or show one when nothing is running.",
      test: "names the next timer, also after a pause and a remove [repaint]",
    },
    "remove-namesake": {
      text: "Removing a timer removes all timers that have the same name, not only the one that was clicked.",
      test: "removes only the clicked one of two timers with the same name",
    },
    "undo-place": {
      text: "Undo puts the removed timer at the end of the list and not back in its old place.",
      test: "brings a removed timer back as if it had never been away [repaint]",
    },
  },
};

/** App → bug → list of [file, text, new text]. */
export const edits = {
  "jods-orders-1": {
    "poll-stops": [
      ["main.ts", `      stock.byId = data as Record<string, number>;
    }
  } catch {
    // Keep the last numbers; ask again below.
  }
  window.setTimeout(pollStock, STOCK_EVERY_MS);`, `      stock.byId = data as Record<string, number>;
    }
    window.setTimeout(pollStock, STOCK_EVERY_MS);
  } catch {
    // Keep the last numbers.
  }`],
    ],
    "stale-warning": [["main.ts", "const inStock = stockOf(line.id, line.stock);", "const inStock = line.stock;"]],
    "sent-twice": [
      ["main.ts", "if (order.sending || lines.length === 0 || !email) return;", "if (lines.length === 0 || !email) return;"],
      ["main.ts", `order.email.trim() === "" || order.sending;`, `order.email.trim() === "";`],
    ],
  },
  "jods-orders-2": {
    "poll-stops": [
      ["main.ts", `      ) as Record<string, number>;
    }
  } catch {
    // keep the numbers we already have
  }
  if (run === stockRun) {
    stockTimer = window.setTimeout(() => pollStock(run), STOCK_EVERY);
  }`, `      ) as Record<string, number>;
    }
    if (run === stockRun) {
      stockTimer = window.setTimeout(() => pollStock(run), STOCK_EVERY);
    }
  } catch {
    // keep the numbers we already have
  }`],
    ],
    "stale-warning": [["main.ts", "return stocks.byId[line.id] ?? line.stock;", "return line.stock;"]],
    "sent-twice": [["main.ts", `order.email.trim() !== "" && !order.sending;`, `order.email.trim() !== "";`]],
  },
  "preact-orders-1": {
    "poll-stops": [
      ["main.tsx", "async function pollStock(stopped: () => boolean): Promise<void> {", "async function pollStock(stopped: () => boolean): Promise<boolean> {"],
      ["main.tsx", `    if (!stopped()) stock.value = { ...stock.value, ...numbers };
  } catch {
    // Keep the last numbers; ask again below.
  }`, `    if (!stopped()) stock.value = { ...stock.value, ...numbers };
    return true;
  } catch {
    // Keep the last numbers.
    return false;
  }`],
      ["main.tsx", `      await pollStock(() => stopped);
      if (!stopped) timer`, `      const loaded = await pollStock(() => stopped);
      if (loaded && !stopped) timer`],
    ],
    "stale-warning": [
      ["main.tsx", "type Line = { id: string; name: string; price: number; quantity: string };", "type Line = { id: string; name: string; price: number; quantity: string; stock: number };"],
      ["main.tsx", `price: product.price, quantity: "1" },`, `price: product.price, quantity: "1", stock: stockOf(product) },`],
      ["main.tsx", "const inStock = stock.value[line.id];", "const inStock = line.stock;"],
      ["main.tsx", "quantity !== null && inStock !== undefined && quantity > inStock", "quantity !== null && quantity > inStock"],
    ],
    "sent-twice": [
      ["main.tsx", `email.value.trim() !== "" && !sending.value`, `email.value.trim() !== ""`],
      ["main.tsx", "  if (sending.value) return;\n", ""],
    ],
  },
  "preact-orders-2": {
    "poll-stops": [
      ["main.tsx", `        }
      } catch {
        // keep the numbers we have
      }
      if (!ignore) timer = setTimeout(poll, STOCK_MS);`, `        }
        if (!ignore) timer = setTimeout(poll, STOCK_MS);
      } catch {
        // keep the numbers we have
      }`],
    ],
    "stale-warning": [
      ["main.tsx", "type Line = { id: string; name: string; price: number; quantity: number };", "type Line = { id: string; name: string; price: number; quantity: number; stock: number };"],
      ["main.tsx", "price: p.price, quantity: 1 }]", "price: p.price, quantity: 1, stock: stock[p.id] ?? p.stock }]"],
      ["main.tsx", "const available = stock[l.id];", "const available = l.stock;"],
      ["main.tsx", "available !== undefined && l.quantity > available", "l.quantity > available"],
    ],
    "sent-twice": [["main.tsx", `email.trim() !== "" && !sending;`, `email.trim() !== "";`]],
  },
  "react-orders-1": {
    "poll-stops": [
      ["main.tsx", `...readStock(data) }));
      } catch {
        // keep the last numbers
      }
      if (!stopped) timer = window.setTimeout(poll, STOCK_MS);`, `...readStock(data) }));
        if (!stopped) timer = window.setTimeout(poll, STOCK_MS);
      } catch {
        // keep the last numbers
      }`],
    ],
    "stale-warning": [
      ["main.tsx", "type Line = { id: string; name: string; price: number; qty: string };", "type Line = { id: string; name: string; price: number; qty: string; stock: number };"],
      ["main.tsx", `price: p.price, qty: "1" }]`, `price: p.price, qty: "1", stock: stock[p.id] ?? p.stock }]`],
      ["main.tsx", "const s = stock[l.id];", "const s = l.stock;"],
      ["main.tsx", "n !== null && s !== undefined && n > s", "n !== null && n > s"],
    ],
    "sent-twice": [
      ["main.tsx", "    !sending &&\n", ""],
      ["main.tsx", "  const sendingRef = useRef(false);\n", ""],
      ["main.tsx", "if (!canSend || sendingRef.current) return;\n    sendingRef.current = true;\n", "if (!canSend) return;\n"],
      ["main.tsx", "      sendingRef.current = false;\n", ""],
      ["main.tsx", "useEffect, useRef, useState,", "useEffect, useState,"],
    ],
  },
  "react-orders-2": {
    "poll-stops": [
      ["App.tsx", `        const data: unknown = res.ok ? await res.json() : null;
        if (!stopped && isStock(data)) setStockMap(data);
      } catch {
        // keep the last numbers
      }
      if (!stopped) timer = window.setTimeout(poll, STOCK_EVERY);`, `        if (!res.ok) return;
        const data: unknown = await res.json();
        if (!stopped && isStock(data)) setStockMap(data);
        if (!stopped) timer = window.setTimeout(poll, STOCK_EVERY);
      } catch {
        // keep the last numbers
      }`],
    ],
    "stale-warning": [
      ["App.tsx", "type Line = { id: string; name: string; price: number; quantity: string };", "type Line = { id: string; name: string; price: number; quantity: string; stock: number };"],
      ["App.tsx", `{ type: "add"; product: Product }`, `{ type: "add"; product: Product; stock: number }`],
      ["App.tsx", "const { product } = action;", "const { product, stock } = action;"],
      ["App.tsx", `price: product.price, quantity: "1" }]`, `price: product.price, quantity: "1", stock }]`],
      ["App.tsx", `dispatch({ type: "add", product })`, `dispatch({ type: "add", product, stock: stockOf(product.id) ?? product.stock })`],
      ["App.tsx", "const stock = stockOf(line.id);", "const stock = line.stock;"],
      ["App.tsx", "quantity !== null && stock !== undefined && quantity > stock", "quantity !== null && quantity > stock"],
    ],
    "sent-twice": [["App.tsx", `email.trim() !== "" && !sending;`, `email.trim() !== "";`]],
  },
  "jods-timers-1": {
    "next-paused": [["main.ts", "if (t.endAt !== null && l > 0 && (", "if (l > 0 && ("]],
    "remove-namesake": [["main.ts", "  state.timers.splice(index, 1);\n", "  state.timers = state.timers.filter((x) => x.name !== t.name);\n"]],
    "undo-place": [
      ["main.ts", `  const at = Math.min(r.index, state.timers.length);
  state.timers.splice(at, 0, copyTimer(r.timer));`, "  state.timers.push(copyTimer(r.timer));"],
    ],
  },
  "jods-timers-2": {
    "next-paused": [
      ["main.ts", `if (stateOf(item, now) === "running" && (!next || item.endAt < next.endAt)) next = item;`, `if (stateOf(item, now) !== "done" && (!next || leftOf(item, now) < leftOf(next, now))) next = item;`],
      ["main.ts", "format(next.endAt - now)", "format(leftOf(next, now))"],
    ],
    "remove-namesake": [
      ["main.ts", "const [timer] = board.items.splice(index, 1);", "const timer = board.items[index];"],
      ["main.ts", "index, until: Date.now() + UNDO_MS };\n", "index, until: Date.now() + UNDO_MS };\n  board.items = board.items.filter((item) => item.name !== timer.name);\n"],
    ],
    "undo-place": [["main.ts", "board.items.splice(Math.min(last.index, board.items.length), 0, { ...last.timer });", "board.items.push({ ...last.timer });"]],
  },
  "preact-timers-1": {
    "next-paused": [
      ["store.ts", `if (t.status === "running" && (best === null || t.endAt < best.endAt)) best = t;`, `if (t.status !== "done" && (best === null || remainingOf(t, at) < remainingOf(best, at))) best = t;`],
      ["store.ts", "  let best: Timer | null = null;\n", "  const at = now.value;\n  let best: Timer | null = null;\n"],
    ],
    "remove-namesake": [["store.ts", "list.filter((t) => t.id !== id);", "list.filter((t) => t.name !== list[index].name);"]],
    "undo-place": [
      ["store.ts", `  const list = [...timers.value];
  list.splice(Math.min(r.index, list.length), 0, r.timer);
`, "  const list = [...timers.value, r.timer];\n"],
    ],
  },
  "preact-timers-2": {
    "next-paused": [
      ["main.tsx", `  let best: Timer | undefined;
  for (const x of list) {
    if (x.status === "running" && (!best || x.endAt < best.endAt)) best = x;
  }
  return best ? \`Next: \${best.name} in \${fmt(best.endAt - t)}\``, `  const left = (x: Timer) => (x.status === "running" ? x.endAt - t : x.leftMs);
  let best: Timer | undefined;
  for (const x of list) {
    if (x.status !== "done" && (!best || left(x) < left(best))) best = x;
  }
  return best ? \`Next: \${best.name} in \${fmt(left(best))}\``],
    ],
    "remove-namesake": [["main.tsx", "list.filter((x) => x.id !== id);", "list.filter((x) => x.name !== list[i].name);"]],
    "undo-place": [
      ["main.tsx", `  const list = [...timers.value];
  list.splice(Math.min(u.index, list.length), 0, u.timer);
  timers.value = list;`, "  timers.value = [...timers.value, u.timer];"],
    ],
  },
  "react-timers-1": {
    "next-paused": [
      ["main.tsx", "let next: { name: string; endAt: number } | null = null;", "let next: { name: string; left: number } | null = null;"],
      ["main.tsx", `    if (t.status === "running" && t.endAt > now && (next === null || t.endAt < next.endAt)) {
      next = { name: t.name, endAt: t.endAt };`, `    const left = remaining(t, now);
    if (left > 0 && (next === null || left < next.left)) {
      next = { name: t.name, left };`],
      ["main.tsx", "formatTime(next.endAt - now)", "formatTime(next.left)"],
    ],
    "remove-namesake": [["main.tsx", "timers.filter((_, i) => i !== index)", "timers.filter((t) => t.name !== timers[index].name)"]],
    "undo-place": [
      ["main.tsx", `      const copy = [...timers];
      copy.splice(Math.min(undo.index, copy.length), 0, undo.timer);
      return { timers: copy, undo: null };`, "      return { timers: [...timers, undo.timer], undo: null };"],
    ],
  },
  "react-timers-2": {
    "next-paused": [
      ["main.tsx", "let nextEnd = Infinity;", "let nextLeft = Infinity;"],
      ["main.tsx", `    if (t.endAt !== null && t.endAt - now > 0 && t.endAt < nextEnd) {
      nextTimer = t;
      nextEnd = t.endAt;`, `    const left = t.endAt === null ? t.left : t.endAt - now;
    if (left > 0 && left < nextLeft) {
      nextTimer = t;
      nextLeft = left;`],
      ["main.tsx", "formatTime(nextEnd - now)", "formatTime(nextLeft)"],
    ],
    "remove-namesake": [["main.tsx", "timers: state.timers.filter((t) => t.id !== action.id),", "timers: state.timers.filter((t) => t.name !== state.timers[index].name),"]],
    "undo-place": [
      ["main.tsx", `      const { timer, index } = state.removed;
      const timers = [...state.timers];
      timers.splice(Math.min(index, timers.length), 0, timer);
      return { ...state, timers, removed: null };`, "      return { ...state, timers: [...state.timers, state.removed.timer], removed: null };"],
    ],
  },
};
