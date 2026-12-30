// npx jods todo-app.js --agents: an agent works in the app too. `/mcp` is an MCP server for what the app shares.
// It reads the data, and what it changes waits until somebody says yes in the page, see waiting.js.
import { randomUUID } from "node:crypto";
import { json, onUpdate, store } from "jods";
import { draft } from "jods/draft";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const address = { type: "string", description: "Only if the app has more than one store: its address, for example /live. read says which there are" };
const tools = [{
  name: "read",
  description: "The data of the app, what already waits for a yes, and what people decided last. Read it before you propose something.",
  inputSchema: { type: "object", properties: { address } },
  annotations: { readOnlyHint: true },
}, {
  name: "code",
  description: "The code of the page, one short file. It says what the data means, for example which keys a new row needs.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
}, {
  name: "propose",
  description: "Proposes changes of the data. People see them in the page at once and say yes or no to each. Until then nothing is changed.",
  inputSchema: {
    type: "object",
    required: ["changes"],
    properties: {
      address,
      changes: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["op", "path"],
          properties: {
            op: { enum: ["set", "add", "remove", "move"], description: "set: another value for a key. add: a new row in a list. remove: a row or a key. move: a row to another place in its list" },
            path: { type: "array", items: { type: ["string", "number"] }, description: 'The keys that lead there. A row of a list by its id, not by its position: ["todos", "a1", "done"]. For add: the list, ["todos"]' },
            value: { description: "For set and add. A new row gets its id by itself" },
            before: { type: ["string", "number"], description: "For add and move: the id of the row that comes right after it. Without it: the end of the list" },
          },
        },
      },
    },
  },
  annotations: { destructiveHint: false },
}];
const instructions = "People and agents work in this app together. Read the data, then propose changes: people see them in the page and say yes or no to each.";

const isList = Array.isArray, isObject = (v) => typeof v === "object" && v !== null && !isList(v);
/** The place of a row. Rows without an id of their own count by their position, as in what waits. */
const placeOf = (list, id) => {
  const at = list.findIndex((row) => (isObject(row) ? row.id : row) === id);
  return at < 0 && Number.isInteger(id) && !list.some((row) => row?.id !== undefined) ? id : at;
};
const say = (v) => JSON.stringify(v);
const walk = (data, path) => path.reduce((at, step, i) => {
  const next = isList(at) ? at[placeOf(at, step)] : isObject(at) && Object.hasOwn(at, step) ? at[step] : undefined;
  if (next === undefined) throw new Error(`There is nothing at ${say(path.slice(0, i + 1))}. There is: ${say(isList(at) ? at.map((row) => row?.id ?? row) : isObject(at) ? Object.keys(at) : at).slice(0, 500)}`);
  return next;
}, data);
/** Does one change in plain data */
const change = (data, { op, path, value, before }) => {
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
  };
  if ((op === "set" || op === "add") && value === undefined) throw new Error(`${op} needs a value`);
  if (op === "add") {
    const into = list(path), named = isObject(value) && !into.some((row) => !isObject(row) || row.id === undefined);
    const row = named ? { id: randomUUID(), ...value } : value;
    if (named && placeOf(into, row.id) >= 0) throw new Error(`There is a row ${say(row.id)} already`);
    return put(into, row);
  }
  const key = path.at(-1), above = path.slice(0, -1), parent = walk(data, above);
  if (op === "move") {
    const from = list(above), [row] = [walk(data, path)];
    from.splice(placeOf(from, key), 1);
    return put(from, row);
  }
  if (op !== "set" && op !== "remove") throw new Error(`op is one of set, add, remove, move`);
  if (isList(parent)) {
    const row = walk(data, path), at = placeOf(parent, key);
    return void (op === "remove" ? parent.splice(at, 1) : (parent[at] = isObject(row) && isObject(value) && "id" in row ? { ...value, id: row.id } : value));
  }
  if (!isObject(parent)) throw new Error(`${say(above)} is a value and has no keys`);
  if (op === "set") return void (parent[key] = value);
  walk(data, path); // says so, if there is nothing
  delete parent[key];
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
const ids = (list) => list.map((row) => row?.id ?? row);

/**
 * names(): the addresses that the app shares. room(address): the store there. code(): the text of the page. url(): where the page is.
 */
export const agents = ({ names, room, code, url, version }) => {
  const plans = new Map(), waiting = store({ rows: [] });
  const show = () => {
    waiting.rows = [...plans].flatMap(([at, { plan, board }]) => plan.changes.map(({ kind, path, was, is }) => {
      // The way to it, with the names that people know: Saturday, Dinner near the hotel, cost
      const where = path.slice(0, -1).flatMap((key, i) => {
        const one = look(board, path.slice(0, i + 1));
        return isObject(one) && one.id !== undefined ? title(one) : isList(one) && i < path.length - 2 ? [] : String(key);
      });
      const key = path.at(-1), list = isList(look(board, path.slice(0, -1))), gone = kind === "remove";
      return { id: say([at, kind, path]), address: at, kind, path, was: was ?? null, is: is ?? null, where: list ? where : [...where, String(key)], name: kind === "order" ? is.map(title).join(", ") : list ? title(gone ? was : is) : "" };
    }));
  };
  const planOf = (at) => {
    if (!plans.has(at)) {
      const board = room(at), plan = draft(board);
      plans.set(at, { plan, board, decided: [] });
      onUpdate(board, show);
      onUpdate(plan.store, show);
    }
    return plans.get(at);
  };
  const short = ({ kind, path, was, is }) => (kind === "order" ? { kind, path, is: ids(is) } : { kind, path, ...(was === undefined ? {} : { was }), ...(is === undefined ? {} : { is }) });
  const which = (given) => {
    const all = names();
    if (!all.length) throw new Error(`Nobody has opened the app yet. Open ${url()} in a browser, then try again`);
    const at = given ?? (all.length === 1 ? all[0] : undefined);
    if (!all.includes(at)) throw new Error(`The app has more than one store. Say which one with "address": ${all.join(", ")}`);
    return planOf(at);
  };
  const call = {
    read({ address: at }) {
      const { plan, board, decided } = which(at);
      return say({ data: json(board), waiting: plan.changes.map(short), decided });
    },
    code,
    propose({ address: at, changes }) {
      const { plan } = which(at);
      if (!isList(changes) || !changes.length) throw new Error("changes is a list that is not empty");
      if (say(changes).includes('"__proto__"')) throw new Error("A key with this name is not possible");
      // In a copy first: if one of them is not possible, none is there
      const asked = json(plan.store), answer = structuredClone(asked);
      changes.forEach((one, i) => {
        try {
          change(answer, one);
        } catch (error) {
          throw new Error(`Nothing is proposed. Change ${i + 1}: ${error.message}`);
        }
      });
      plan.propose(answer, asked);
      const all = plan.changes.map(short);
      return `${all.length} ${all.length === 1 ? "change waits" : "changes wait"} for a yes in the page: ${say(all)}`;
    },
  };
  const answer = ({ method, params = {} }) => {
    if (method === "initialize") return { protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0], capabilities: { tools: {} }, serverInfo: { name: "jods", version }, instructions };
    if (method === "ping") return {};
    if (method === "tools/list") return { tools };
    if (method !== "tools/call") return undefined;
    if (!Object.hasOwn(call, params.name)) return { content: [{ type: "text", text: `There is no tool ${params.name}` }], isError: true };
    try {
      return { content: [{ type: "text", text: call[params.name](params.arguments ?? {}) }] };
    } catch (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
  };
  return {
    /** A store with what waits, for the pages */
    waiting,
    /** One message of an agent, as text. Gives back what to answer: a number for the state, and data. */
    mcp(text) {
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return [400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "This is not JSON" } }];
      }
      if (!isObject(message) || typeof message.method !== "string") return message?.id !== undefined && message.method === undefined && isObject(message) ? [202] : [400, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "This is not a request" } }];
      if (message.id === undefined) return [202]; // it only tells us something
      const result = answer(message);
      return [200, { jsonrpc: "2.0", id: message.id, ...(result ? { result } : { error: { code: -32601, message: `There is no ${message.method} here` } }) }];
    },
    /** A person says yes or no. It counts only for exactly what that person saw. */
    decide({ rows, yes }) {
      const verb = yes ? "accept" : "reject", exact = ({ kind, path, was, is }) => JSON.stringify([kind, path, was ?? null, is ?? null], (_, v) => (isObject(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
      for (const [at, { plan, decided }] of plans) {
        // What is another one by now is not among them, and neither is what somebody else was faster with
        const seen = new Set(rows.filter((row) => row.address === at).map(exact)), found = plan.changes.filter((one) => seen.has(exact(one)));
        found.forEach((one) => plan[verb](one));
        decided.push(...found.map((one) => ({ yes, ...short(one) })));
        decided.splice(0, decided.length - 20);
      }
    },
  };
};
