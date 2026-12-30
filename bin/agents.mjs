// npx jods todo-app.js --agents: an agent works in the app too. `/mcp` is an MCP server for what the app shares.
// It reads the data, and what it changes waits until somebody says yes in the page, see waiting.js.
import { randomUUID } from "node:crypto";
import { json, onUpdate, store } from "jods";
import { draft } from "jods/draft";
import { serve } from "jods/live/server";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
/** What an agent is told. all: the addresses of the stores that people share in the app */
const tools = (all) => {
  const address = all.length > 1 && { address: { enum: all, description: "Which store of the app" } };
  return [{
    name: "read",
    description: "The data of the app, and what waits for a yes. Also what happened since your last read, if there is something: decided (yes or no to what you proposed), changed (what people changed themselves), said (what they wrote to you). people: how many have the page open right now.",
    inputSchema: { type: "object", properties: { ...address, wait: { type: "boolean", description: "true: answer only when people have decided about everything or said something, after 50 seconds at the latest" } } },
    annotations: { readOnlyHint: true },
  }, {
    name: "code",
    description: "The code of the page, it is short. It says what the data means: units, formats, and which keys a new row needs.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  }, {
    name: "propose",
    description: "Proposes changes of the data. People see each of them in the page at once, with your reason, and say yes or no to it. Until then nothing is changed, and what they write in the meantime stays. It waits until somebody decides. Another value for the same key takes the place of the one that waits.",
    inputSchema: {
      type: "object",
      required: ["changes"],
      properties: {
        ...address,
        changes: {
          type: "array",
          items: {
            type: "object",
            required: ["op", "path"],
            properties: {
              op: { enum: ["set", "add", "remove", "move"], description: "set: another value for a key. add: a new row in a list. remove: a row or a key. move: a row to another place, or with order: a whole list into another order. All moves in one list wait as one change" },
              path: { type: "array", items: { type: ["string", "number"] }, description: 'The keys that lead there. A row of a list by its id, not by its position: ["todos", "a1", "done"]. For add: the list, ["todos"]' },
              value: { description: "For set and add. A new row gets its id by itself" },
              before: { type: ["string", "number"], description: "For add and move: the id of the row that comes right after it. Without it: the end of the list. Several rows before the same one stay in your order" },
              order: { type: "array", items: { type: ["string", "number"] }, description: "For move, with the path of a list: the ids of all its rows, in the new order" },
              why: { type: "string", description: "A few words for the people who decide, for example: twice in the list, or: my guess, please check the price" },
            },
          },
        },
        instead: { type: "boolean", description: "true: first take back everything of yours that still waits. With changes: [] only that" },
      },
    },
    annotations: { destructiveHint: false },
  }];
};
const instructions = `People and agents work in this app at the same time.
1. read gives the data, code says what it means.
2. propose changes. People see each one in the page and say yes or no. Say why, in a few words: they see that too.
3. read with wait: true answers when they have decided. If nobody does for a while, tell the person who asked you, and read again later. Do not propose again what they refused, unless they said how they want it.`;

const isList = Array.isArray, isObject = (v) => typeof v === "object" && v !== null && !isList(v);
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
/** Does one change in plain data. Gives back the way to what is different now */
const change = (data, { op, path, value, before, order }) => {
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
    return [...path, put(into, row)];
  }
  if (op === "move" && order) {
    const rows = list(path), places = isList(order) ? order.map((id) => placeOf(rows, id)) : [];
    if (places.length !== rows.length || new Set(places).size !== rows.length || places.includes(-1)) throw new Error(`order needs each row once: ${say(ids(rows))}`);
    rows.splice(0, rows.length, ...places.map((at) => rows[at]));
    return path;
  }
  const key = path.at(-1), above = path.slice(0, -1), parent = walk(data, above);
  if (op === "move") {
    const from = list(above), [row] = [walk(data, path)];
    from.splice(placeOf(from, key), 1);
    put(from, row);
    return above;
  }
  if (op !== "set" && op !== "remove") throw new Error(`op is one of set, add, remove, move`);
  if (isList(parent)) {
    const row = walk(data, path), at = placeOf(parent, key);
    if (op === "remove") parent.splice(at, 1);
    else parent[at] = isObject(row) && isObject(value) && "id" in row ? { ...value, id: row.id } : value;
    return path;
  }
  if (!isObject(parent)) throw new Error(`${say(above)} is a value and has no keys`);
  if (op === "set") {
    parent[key] = value;
    return path;
  }
  walk(data, path); // says so, if there is nothing
  delete parent[key];
  return path;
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
const exact = ({ kind, path, was, is }) => JSON.stringify([kind, path, was ?? null, is ?? null], (_, v) => (isObject(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
/** A change in the words of `propose` */
const told = ({ kind, path, was, is, why }, board) => {
  const row = kind === "add" && isList(look(board, path.slice(0, -1))), because = why && { why };
  if (kind === "order") return { op: "move", path, order: ids(is), ...because };
  if (row) return { op: "add", path: path.slice(0, -1), value: is, ...because };
  return { op: kind === "remove" ? kind : "set", path, ...(was !== undefined && { was }), ...(kind !== "remove" && { value: is }), ...because };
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
 * names(): the addresses that the app shares. room(address): the store there. code(): the text of the page. url(): where the page is.
 */
export const agents = ({ names, room, code, url, version }) => {
  const plans = new Map(), waiting = store({ rows: [] });
  let people = 0;
  const show = () => {
    waiting.rows = [...plans].flatMap(([at, { plan, board, whys }]) => plan.changes.map(({ kind, path, was, is }) => {
      // The way to it, with the names that people know: Saturday, Dinner near the hotel, cost
      const where = path.slice(0, -1).flatMap((key, i) => {
        const one = look(board, path.slice(0, i + 1));
        return isObject(one) && one.id !== undefined ? title(one) : isList(one) && i < path.length - 2 ? [] : String(key);
      });
      const list = isList(look(board, path.slice(0, -1))), name = kind === "order" ? is.map(title).join(", ") : list ? title(kind === "remove" ? was : is) : "";
      return { id: say([at, kind, path]), address: at, kind, path, was: was ?? null, is: is ?? null, where: list ? where : [...where, String(path.at(-1))], name, why: whys.get(say([kind, path])) ?? "" };
    }));
    for (const one of plans.values()) if (!one.plan.changes.length) wake(one);
  };
  const wake = (one) => one.waiters.splice(0).forEach((answer) => answer());
  const planOf = (at) => {
    if (!plans.has(at)) {
      const board = room(at), plan = draft(board);
      // whys: the reasons of what waits. decided, said: since the last read. last: the data at that time
      plans.set(at, { plan, board, whys: new Map(), decided: [], said: [], last: undefined, waiters: [] });
      onUpdate(board, show);
      onUpdate(plan.store, show);
    }
    return plans.get(at);
  };
  const which = (given) => {
    const all = names();
    if (!all.length) throw new Error(`Nobody has opened the app yet. Open ${url()} in a browser, then try again`);
    const at = given ?? (all.length === 1 ? all[0] : undefined);
    if (!all.includes(at)) throw new Error(`The app has more than one store. Say which one with "address": ${all.join(", ")}`);
    return planOf(at);
  };
  const waits = ({ plan, board, whys }) => plan.changes.map((one) => told({ ...one, why: whys.get(say([one.kind, one.path])) }, board));
  const news = (one) => {
    const { board, decided, said, last } = one, data = json(board), theirs = new Set(decided.filter(({ yes }) => yes).map((d) => d.exact));
    const changed = last ? between(last, data).filter((c) => !theirs.has(exact(c))).map((c) => told(c, board)) : [];
    Object.assign(one, { last: structuredClone(data), decided: [], said: [] });
    return say({ data, waiting: waits(one), people, ...(decided.length && { decided: decided.map((d) => d.told) }), ...(changed.length && { changed }), ...(said.length && { said }) });
  };
  const call = {
    read({ address: at, wait }) {
      const one = which(at);
      if (!wait || !one.plan.changes.length || one.said.length) return news(one);
      return new Promise((ready) => {
        const answer = () => {
          clearTimeout(late);
          ready(news(one));
        };
        const late = setTimeout(() => {
          one.waiters.splice(one.waiters.indexOf(answer), 1);
          answer();
        }, 50_000);
        one.waiters.push(answer);
      });
    },
    code,
    propose({ address: at, changes, instead }) {
      const one = which(at), { plan, board, whys } = one;
      if (!isList(changes) || (!changes.length && !instead)) throw new Error("changes is a list that is not empty");
      if (say(changes).includes('"__proto__"')) throw new Error("A key with this name is not possible");
      // In a copy first: if one of them is not possible, none is there
      const asked = json(instead ? board : plan.store), answer = structuredClone(asked);
      const ways = changes.map((what, i) => {
        try {
          return change(answer, what);
        } catch (error) {
          throw new Error(`Nothing is proposed. Change ${i + 1}: ${error.message}`);
        }
      });
      if (instead) plan.reject();
      plan.propose(answer, asked);
      const old = new Map(whys);
      whys.clear();
      for (const { kind, path } of plan.changes) {
        const key = say([kind, path]), about = changes.filter(({ op }, i) => (op === "move") === (kind === "order") && ways[i].every((step, k) => step === path[k]));
        const why = about.length ? [...new Set(about.map((what) => what.why).filter(Boolean))].join(". ").slice(0, 500) : old.get(key);
        if (why) whys.set(key, why);
      }
      const all = waits(one);
      if (!all.length) return "Nothing waits for a yes";
      return `${all.length} ${all.length === 1 ? "change waits" : "changes wait"} for a yes in the page${people ? "" : `, but nobody has it open right now: ${url()}`}. read with "wait": true answers when people have decided. What waits: ${say(all)}`;
    },
  };
  const answer = async ({ method, params = {} }) => {
    if (method === "initialize") return { protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0], capabilities: { tools: {} }, serverInfo: { name: "jods", version }, instructions };
    if (method === "ping") return {};
    if (method === "tools/list") return { tools: tools(names()) };
    if (method !== "tools/call") return undefined;
    if (!Object.hasOwn(call, params.name)) return { content: [{ type: "text", text: `There is no tool ${params.name}` }], isError: true };
    try {
      return { content: [{ type: "text", text: await call[params.name](params.arguments ?? {}) }] };
    } catch (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
  };
  return {
    /** A store with what waits, for the pages */
    waiting,
    /** A page is open: it hears what waits */
    page(socket) {
      people++;
      socket.addEventListener("close", () => people--);
      serve(waiting, socket, { canWrite: () => false });
    },
    /** One message of an agent, as text. Gives back what to answer: a number for the state, and data. */
    async mcp(text) {
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return [400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "This is not JSON" } }];
      }
      if (!isObject(message) || typeof message.method !== "string") return message?.id !== undefined && message.method === undefined && isObject(message) ? [202] : [400, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "This is not a request" } }];
      if (message.id === undefined) return [202]; // it only tells us something
      const result = await answer(message);
      return [200, { jsonrpc: "2.0", id: message.id, ...(result ? { result } : { error: { code: -32601, message: `There is no ${message.method} here` } }) }];
    },
    /** What people said in the page: yes or no to these rows, and a few words if they want */
    decide({ rows = [], yes, said }) {
      const words = typeof said === "string" ? said.trim().slice(0, 1000) : "";
      for (const [at, one] of plans) {
        const { plan, board, whys, decided } = one;
        // What is another one by now is not among them, and neither is what somebody else was faster with
        const seen = new Set(rows.filter((row) => row.address === at).map(exact)), found = plan.changes.filter((change) => seen.has(exact(change)));
        decided.push(...found.map((change) => ({ yes, exact: exact(change), told: { yes, ...told({ ...change, why: whys.get(say([change.kind, change.path])) }, board), ...(words && { said: words }) } })));
        found.forEach((change) => plan[yes ? "accept" : "reject"](change));
        if (words && !rows.length) {
          one.said.push(words);
          wake(one);
        }
      }
    },
  };
};
