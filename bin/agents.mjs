// npx jods todo-app.js --agents: an agent works in the app too. `/mcp` is an MCP server for what the app shares.
// It reads the data, and what it changes waits until somebody says yes in the page, see waiting.js.
import { randomUUID } from "node:crypto";
import { json, onUpdate, store } from "jods";
import { draft } from "jods/draft";
import { serve } from "jods/live/server";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
/** What an agent is told */
const tools = [{
  name: "read",
  description: "The data of the app, what waits for a yes, and people: how many have the page open right now. Every answer, also of propose and say, has what happened since the one before, if there is something: decided (yes or no to what you proposed, and said, if they wrote why), changed (what people changed themselves), said (what they wrote to you. OK: they pressed the button below your message).",
  inputSchema: { type: "object", properties: { wait: { type: "boolean", description: "true: the answer comes when people have decided about everything that waits, or wrote to you, after 50 seconds at the latest. What they change themselves does not end it" } } },
  annotations: { readOnlyHint: true },
}, {
  name: "code",
  description: "The code of the page, it is short. It says what the data means: units, formats, which keys a new row needs. People see rows in the order of the list, unless this code sorts them.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
}, {
  name: "propose",
  description: `Proposes changes of the data. The answer comes at once, and says what waits now: names is how people see the new order of a list. People see each change in the page, with your reason, and say yes or no to it. Until then nothing is changed, however long it takes. What people write in the meantime stays.
What waits can be changed: set a key of a new row again, or remove the new row. A change is gone when you set the value that is there now.`,
  inputSchema: {
    type: "object",
    required: ["changes"],
    properties: {
      changes: {
        type: "array",
        description: "All of them or none: if one is not possible, the answer says why, and nothing is proposed",
        items: {
          type: "object",
          required: ["op", "path"],
          properties: {
            op: { enum: ["set", "add", "remove", "move"], description: "set: another value for a key. add: a new row in a list. remove: a row or a key. move: a row to another place, or with order: several. All moves in one list wait as one change" },
            path: { type: "array", items: { type: ["string", "number"] }, description: 'The keys that lead there. A row of a list by its id, not by its position: ["todos", "a1", "done"]. For add: the list, ["todos"]' },
            value: { description: "For set and add. A new row gets its id by itself" },
            before: { type: ["string", "number"], description: "For add and move: the id of the row that comes right after it. Without it: the end of the list. Several rows before the same one stay in your order" },
            order: { type: "array", items: { type: ["string", "number"] }, description: "For move, with the path of a list: the ids of its rows in the new order. Rows that you leave out keep their position" },
            why: { type: "string", description: "A few words for the people who decide, for example: twice in the list, or: my guess, please check the price" },
          },
        },
      },
      instead: { type: "boolean", description: "true: first take back everything of yours that still waits. With changes: [] only that" },
    },
  },
  annotations: { destructiveHint: false },
}, {
  name: "say",
  description: "A short message to the people in the page, for example an answer to what they said, or a question about the data. They see one at a time, the last one. What they write back comes with your next answer.",
  inputSchema: { type: "object", required: ["text"], properties: { text: { type: "string" } } },
  annotations: { destructiveHint: false },
}];
const instructions = `People and agents work in this app at the same time.
1. read gives the data, code says what it means.
2. propose changes. People see each one in the page and say yes or no. Say why, in a few words: they see that too.
3. read with wait: true answers when they have decided. If nobody does for a while, tell the person who asked you, and read again later. Do not propose again what they refused, unless they said how they want it.
4. If this server does not answer, the app starts anew. Try again in a few seconds: nothing of this is lost.`;

const isList = Array.isArray, isObject = (v) => typeof v === "object" && v !== null && !isList(v);
const sorted = (_, v) => (isObject(v) ? Object.fromEntries(Object.entries(v).sort()) : v), like = (a, b) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted);
/** The place of a row. Rows without an id of their own count by their position, as in what waits. */
const placeOf = (list, id) => {
  const at = list.findIndex((row) => (isObject(row) ? row.id : row) === id);
  return at < 0 && Number.isInteger(id) && !list.some((row) => row?.id !== undefined) ? id : at;
};
const say = (v) => JSON.stringify(v);
const ids = (list) => list.map((row) => row?.id ?? row);
const walk = (data, path) => path.reduce((at, step, i) => {
  const next = isList(at) ? at[placeOf(at, step)] : isObject(at) && Object.hasOwn(at, step) ? at[step] : undefined;
  if (next === undefined) throw new Error(`There is nothing at ${say(path.slice(0, i + 1))}. There is: ${say(isList(at) ? ids(at) : isObject(at) ? Object.keys(at) : at).slice(0, 500)}`);
  return next;
}, data);
/** Does one change in plain data. first: the data before the others. Gives back the way to what is different now, and true if nothing is */
const change = (data, { op, path, value, before, order }, first) => {
  if (!isList(path) || !path.length) throw new Error("path is a list of keys that is not empty");
  const list = (at) => {
    const found = walk(data, at);
    if (!isList(found)) throw new Error(`${say(at)} is not a list. Use set for the key of an object`);
    return found;
  };
  const put = (into, row) => {
    const at = before === undefined ? into.length : placeOf(into, before);
    if (at < 0) throw new Error(`before: there is no row ${say(before)}`);
    into.splice(at, 0, row);
    return isObject(row) && row.id !== undefined ? row.id : row;
  };
  if ((op === "set" || op === "add") && value === undefined) throw new Error(`${op} needs a value`);
  if (op === "add") {
    const into = list(path), named = isObject(value) && !into.some((row) => !isObject(row) || row.id === undefined);
    const row = named ? { id: randomUUID(), ...value } : value;
    if (named && placeOf(into, row.id) >= 0) throw new Error(`There is a row ${say(row.id)} already`);
    return [[...path, put(into, row)]];
  }
  if (op === "move" && order) {
    if (!isList(order)) throw new Error("order is a list of ids");
    const rows = list(path), old = look(first, path) ?? [];
    // A row that one of the changes before this one took out has no place any more
    const from = order.filter((id) => placeOf(rows, id) >= 0 || placeOf(old, id) < 0).map((id) => {
      const at = placeOf(rows, id);
      if (at < 0) throw new Error(`order: there is no row ${say(id)}. There is: ${say(ids(rows))}`);
      return at;
    });
    if (new Set(from).size !== from.length) throw new Error("order names a row twice");
    const moved = from.map((at) => rows[at]), was = [...rows];
    from.sort((a, b) => a - b).forEach((at, i) => (rows[at] = moved[i]));
    return [path, was.every((row, i) => row === rows[i])];
  }
  const key = path.at(-1), above = path.slice(0, -1), parent = walk(data, above);
  if (op === "move") {
    const from = list(above), row = walk(data, path), was = [...from];
    from.splice(placeOf(from, key), 1);
    put(from, row);
    return [above, was.every((row, i) => row === from[i])];
  }
  if (op !== "set" && op !== "remove") throw new Error(`op is one of set, add, remove, move`);
  if (isList(parent)) {
    const row = walk(data, path), at = placeOf(parent, key);
    if (op === "remove") return parent.splice(at, 1), [path];
    parent[at] = isObject(row) && isObject(value) && "id" in row ? { ...value, id: row.id } : value;
    return [path, like(row, parent[at])];
  }
  if (!isObject(parent)) throw new Error(`${say(above)} is a value and has no keys`);
  if (op === "set") {
    const was = parent[key];
    parent[key] = value;
    return [path, like(was, value)];
  }
  walk(data, path); // says so, if there is nothing
  delete parent[key];
  return [path];
};

/** What is there, or undefined */
const look = (data, path) => {
  try {
    return walk(data, path);
  } catch {
    return undefined;
  }
};
/** What a person calls this row: its first text with a word in it. Not a time, and not the id of something else */
const title = (row) => {
  if (!isObject(row)) return String(row);
  const texts = Object.entries(row).filter(([key, v]) => key !== "id" && typeof v === "string" && v).map(([, v]) => v);
  return String(row.title || row.text || row.name || texts.find((v) => /\p{L}{2}/u.test(v) && !/^[\da-f]{8}-[\da-f-]{27}$/i.test(v)) || texts[0] || say(row));
};
/** The same for the same change, also after it went to a page and came back */
const exact = ({ kind, path, was, is }) => JSON.stringify([kind, path, was ?? null, is ?? null], sorted);
/**
 * A change in the words of `propose`. rows: the lists with everything in them. there: what is there already, for the place of a new row.
 * One after the other they give `rows`: what is gone, then what is new, then the order of all of it
 */
const told = ({ kind, path, was, is }, rows, there, why) => {
  const above = path.slice(0, -1), into = look(there, above), because = why && { why };
  if (kind === "order") return { op: "move", path, order: ids(is), names: is.map(title).join(", ").slice(0, 1000), ...because };
  if (kind !== "add" || !isList(into)) return { op: kind === "remove" ? kind : "set", path, ...(was !== undefined && { was }), ...(kind !== "remove" && { value: is }), ...because };
  const all = look(rows, above), next = all.slice(placeOf(all, path.at(-1)) + 1).find((row) => isObject(row) && placeOf(into, row.id) >= 0);
  return { op: "add", path: above, value: is, ...(next && { before: next.id }), ...because };
};
/** What is different between two states of the data */
const between = (was, is) => {
  const plan = draft(store(structuredClone(was)));
  plan.propose(is);
  const { changes } = plan;
  plan.end();
  return changes;
};

/**
 * names(): the addresses that the app shares. room(at): the store there. code(): the text of the page. url(): where the page is.
 * kept: what this file writes stays there over a new start of the server, { read, write } of one text
 */
export const agents = ({ names, room, code, url, version, kept }) => {
  const works = new Map(), views = new Map();
  let before = {}, written;
  try {
    before = JSON.parse(kept.read() ?? "{}");
  } catch {
    // Somebody wrote something else into it
  }
  /** What the pages at one address see */
  const view = (at) => {
    if (!views.has(at)) views.set(at, { people: 0, seen: store({ address: at, rows: [], note: "" }) });
    return views.get(at);
  };
  const why = ({ whys }, { kind, path }) => whys.get(say([kind, path]));
  const waits = (one) => one.plan.changes.map((change) => told(change, one.plan.store, one.board, why(one, change)));
  const follow = (data, { yes, ...what }) => {
    try {
      if (yes) change(data, what);
    } catch {
      // Somebody took away what it is in, before they said yes
    }
  };
  /** The data as the agent knows it: that of its last answer, with what it proposed and people have accepted since */
  const known = ({ last, decided, board }) => {
    const data = structuredClone(last ?? json(board));
    if (last) decided.forEach((one) => follow(data, one));
    return data;
  };
  const save = () => {
    const all = Object.fromEntries([...works].map(([at, one]) => [at, { waiting: waits(one), note: one.seen.note, decided: one.decided, said: one.said, last: one.last }]));
    const text = say({ ...before, ...all });
    if (text !== written) kept.write((written = text));
  };
  const idle = ({ plan, seen }) => !plan.changes.length && !seen.note;
  const wake = (one) => one.waiters.splice(0).forEach((answer) => answer());
  const show = (one) => {
    const { at, board, plan, seen } = one;
    seen.rows = plan.changes.map(({ kind, path, was, is }) => {
      // The way to it, with the names that people know: Saturday, Dinner near the hotel, cost
      const where = path.slice(0, -1).flatMap((key, i) => {
        const step = look(board, path.slice(0, i + 1));
        return isObject(step) && step.id !== undefined ? title(step) : isList(step) && i < path.length - 2 ? [] : String(key);
      });
      const list = isList(look(board, path.slice(0, -1))), name = kind === "order" ? is.map(title).join(", ") : list ? title(kind === "remove" ? was : is) : "";
      return { id: say([at, kind, path]), kind, path, was: was ?? null, is: is ?? null, where: list ? where : [...where, String(path.at(-1))], name, why: why(one, { kind, path }) ?? "" };
    });
    if (idle(one)) wake(one);
    save();
  };
  /** Does all of the changes, or none. Gives back what the agent should know about them */
  const put = ({ board, plan, whys }, changes, instead) => {
    const asked = json(instead ? board : plan.store), answer = structuredClone(asked), waited = new Set(plan.changes.map(exact));
    const done = changes.map((what, i) => {
      try {
        return change(answer, what, asked);
      } catch (error) {
        throw new Error(`Nothing is proposed. Change ${i + 1}: ${error.message}`);
      }
    });
    if (instead) plan.reject();
    plan.propose(answer, asked);
    const old = new Map(whys);
    whys.clear();
    for (const { kind, path } of plan.changes) {
      const key = say([kind, path]), about = changes.filter(({ op }, i) => (op === "move") === (kind === "order") && done[i][0].every((step, k) => step === path[k]));
      const why = about.length ? [...new Set(about.map((what) => what.why).filter(Boolean))].join(". ").slice(0, 500) : old.get(key);
      if (why) whys.set(key, why);
    }
    const all = plan.changes.length, more = plan.changes.filter((change) => !waited.has(exact(change))).length;
    return [
      all ? `${all} ${all === 1 ? "change waits" : "changes wait"} for a yes in the page${more < all ? `, ${more} of them new` : ""}` : "Nothing waits for a yes",
      ...done.flatMap(([, same], i) => (same ? [`Change ${i + 1} changes nothing, it is like that already`] : [])),
    ];
  };
  const workAt = (at) => {
    if (!works.has(at)) {
      const board = room(at), { waiting = [], note = "", decided = [], said = [], last } = before[at] ?? {};
      // whys: the reasons of what waits. decided, said: what the agent has not heard yet. last: the data as it knows it
      const one = { at, board, plan: draft(board), seen: view(at).seen, whys: new Map(), decided, said, last, waiters: [] };
      one.seen.note = note;
      for (const what of waiting) {
        const { op, path, was, value } = what, now = look(board, op === "add" ? [...path, value?.id ?? value] : path);
        if (op !== "move" && say(now) !== say(was)) continue; // It is another one by now
        try {
          put(one, [what]);
        } catch {
          // It is not possible any more
        }
      }
      works.set(at, one);
      // show() reads the note, so both run again when that changes
      onUpdate(board, () => show(one));
      onUpdate(one.plan.store, () => show(one));
    }
    return works.get(at);
  };
  const which = (path) => {
    const all = names();
    if (!all.length) throw new Error(`Nobody has opened the app yet. Open ${url()} in a browser, then try again`);
    if (path ? all.includes(path) : all.length === 1) return workAt(path || all[0]);
    throw new Error(path
      ? `The app has no data at ${path} yet. Open ${url()}${path} in a browser, then try again`
      : `The app has data at more than one address. Somebody has to say which one, in the address of this server: ${url()}/mcp/trip/vienna for the page ${url()}/trip/vienna, or what the code says in sync()`);
  };
  /** What the agent does not know yet. sent(): now it does */
  const news = (one) => {
    const { at, board, last } = one, decided = [...one.decided], said = [...one.said], data = structuredClone(json(board));
    const before = known(one), changed = last ? between(before, data).map((change) => told(change, data, before)) : [];
    return {
      data,
      now: { waiting: waits(one), people: view(at).people },
      since: { ...(decided.length && { decided }), ...(changed.length && { changed }), ...(said.length && { said: said.map(({ words }) => words) }) },
      sent() {
        one.decided = one.decided.filter((d) => !decided.includes(d));
        one.said = one.said.filter((one) => !said.includes(one));
        one.last = data;
        save();
      },
    };
  };
  const nobody = ({ at }) => (view(at).people ? "" : `, but nobody has it open right now (${url()})`);
  const call = {
    async read(one, { wait }) {
      if (wait && !idle(one) && !one.said.length) {
        await new Promise((ready) => {
          const late = setTimeout(() => {
            one.waiters.splice(one.waiters.indexOf(answer), 1);
            ready();
          }, 50_000);
          const answer = () => {
            clearTimeout(late);
            ready();
          };
          one.waiters.push(answer);
        });
      }
      const { data, now, since, sent } = news(one);
      return [say({ data, ...now, ...since }), sent];
    },
    code: () => [code()],
    propose(one, { changes, instead }) {
      if (!isList(changes) || (!changes.length && !instead)) throw new Error("changes is a list that is not empty");
      if (say(changes).includes('"__proto__"')) throw new Error("A key with this name is not possible");
      const [first, ...rest] = put(one, changes, instead), { now, since, sent } = news(one);
      return [`${[first + (now.waiting.length ? nobody(one) : ""), ...rest].join(".\n")}.\n${say({ ...now, ...since })}`, sent];
    },
    say(one, { text }) {
      if (typeof text !== "string" || !text.trim()) throw new Error("text is what people read");
      one.seen.note = text.trim().slice(0, 1000);
      const { since, sent } = news(one);
      return [`People see it in the page${nobody(one)}.${Object.keys(since).length ? "\n" + say(since) : ""}`, sent];
    },
  };
  const answer = async (path, { method, params = {} }) => {
    if (method === "initialize") return [{ protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0], capabilities: { tools: {} }, serverInfo: { name: "jods", version }, instructions }];
    if (method === "ping") return [{}];
    if (method === "tools/list") return [{ tools }];
    if (method !== "tools/call") return [];
    const text = (text, more) => ({ content: [{ type: "text", text }], ...more });
    if (!Object.hasOwn(call, params.name)) return [text(`There is no tool ${params.name}`, { isError: true })];
    try {
      const [words, sent] = await call[params.name](params.name === "code" ? undefined : which(path), params.arguments ?? {});
      return [text(words), sent];
    } catch (error) {
      return [text(error.message, { isError: true })];
    }
  };
  return {
    /** What the pages at this address see: { address, rows, note } */
    seen: (at) => view(at).seen,
    /** A page is open at this address: it hears what waits there */
    page(socket, at) {
      const one = view(at);
      if (Object.hasOwn(before, at)) workAt(at);
      one.people++;
      socket.addEventListener("close", () => --one.people || works.has(at) || views.delete(at));
      serve(one.seen, socket, { canWrite: () => false });
    },
    /** One message of an agent, as text. Gives back what to answer: a number for the state, data, and what to call when it has arrived */
    async mcp(path, text) {
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return [400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "This is not JSON" } }];
      }
      if (!isObject(message) || typeof message.method !== "string") return message?.id !== undefined && message.method === undefined && isObject(message) ? [202] : [400, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "This is not a request" } }];
      if (message.id === undefined) return [202]; // it only tells us something
      const [result, sent] = await answer(path, message);
      return [200, { jsonrpc: "2.0", id: message.id, ...(result ? { result } : { error: { code: -32601, message: `There is no ${message.method} here` } }) }, sent];
    },
    /** What people said in a page at this address: yes or no to these rows, and a few words if they want. Without rows it answers the message of the agent */
    decide(at, { rows = [], yes, said }) {
      const one = works.get(at), words = typeof said === "string" ? said.trim().slice(0, 1000) : "";
      if (!one) return;
      const { plan, board } = one;
      // What is another one by now is not among them, and neither is what somebody else was faster with
      const seen = new Set(rows.map(exact)), found = plan.changes.filter((change) => seen.has(exact(change))), data = known(one);
      for (const change of found) {
        const { kind, path } = change, because = why(one, change);
        let what = told(change, plan.store, data, because);
        plan[yes ? "accept" : "reject"](change);
        // Where it went, and without the rows that the agent does not know yet: others still wait, or people have added them
        if (yes) what = told(kind === "order" ? { ...change, is: look(json(board), path).filter((row) => placeOf(look(data, path) ?? [], row?.id ?? row) >= 0) } : change, json(board), data, because);
        what = { yes, ...what, ...(words && found.length === 1 && { said: words }) };
        follow(data, what);
        one.decided.push(what);
      }
      if (rows.length ? words && found.length !== 1 : words || one.seen.note) one.said.push({ words: words || "OK" });
      if (!rows.length) one.seen.note = "";
      if (one.said.length || idle(one)) wake(one);
      save();
    },
  };
};
