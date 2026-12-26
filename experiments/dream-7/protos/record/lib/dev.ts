import { logOf, type Message } from "./log";
import { NODE, trace, type Node } from "./state";

/** For development: what changed last, and which line of code did it. */
type Entry = { id: number; what: string; from: string; to: string; line: string; why: string; time: number; draw: number };
const all: Entry[] = [];
const names = new WeakMap<object, string>();
let count = 0;
let draws = 0;

const print = (value: any): string => {
  if (value === undefined) return "nothing";
  if (!value || typeof value != "object") return JSON.stringify(value);
  const name = value.id ?? value.name ?? value.title;
  return Array.isArray(value) ? `[${value.length} things]` : name === undefined ? "{ … }" : `{ ${JSON.stringify(name)} }`;
};

/** Finds an object from the start of its state, for example `items[2]`. Slow, and only used in development. */
function path(data: any): string {
  const node: Node = data[NODE];
  const seen = new Set<any>();
  const queue: [any, string][] = [[(node.home as any).root, ""]];
  for (const [at, name] of queue) {
    if (at === data) return name;
    if (seen.has(at) || seen.size > 5000) continue;
    seen.add(at);
    for (const key of Object.keys(at)) {
      const child = at[key]?.[NODE]?.data;
      if (child) queue.push([child, Array.isArray(at) ? `${name}[${key}]` : name ? `${name}.${key}` : key]);
    }
  }
  return "(not in the state) " + print(data);
}

/** The first two lines of the stack that are in the app: where it was written, and who called that. */
function line() {
  const lines = (new Error().stack ?? "").split("\n").slice(1);
  const own = lines.filter((text) => !/node_modules|node:|<anonymous>|\/lib\/(state|log|dev|html|history|save|sync)\.ts/.test(text));
  return own.slice(0, 2).map((text) => text.trim().replace(/^at /, "").replace(/\(?(?:https?:\/\/[^/]+|file:\/\/)?\/?(?:[^\s()]*\/)?([^/\s()]+:\d+):\d+\)?/, "($1)")).join(" < ");
}

trace.write = (data, key, old, value, by) => {
  if (typeof key == "symbol") return;
  const list = Array.isArray(data);
  const { event } = globalThis as { event?: Event };
  const target = event?.target as HTMLElement | undefined;
  const why = by ? "a record" : event ? `${event.type}${target?.dataset ? ` on <${target.localName}> ${(target.getAttribute("aria-label") ?? target.dataset.testid ?? target.textContent ?? "").trim().slice(0, 20)}` : ""}` : "no event";
  const place = path(data);
  const last = all.at(-1);
  const where = by ?? line();
  // One splice() writes many places: only its first line counts.
  if (list && last?.what == place && last.line == where && last.draw == draws) {
    last.to = `[${key == "length" ? value : Math.max(data.length, +key + 1)} things]`;
    return;
  }
  all.push({ id: ++count, what: list ? place : place ? `${place}.${key}` : key, from: list ? `[${data.length} things]` : print(old), to: list ? `[${key == "length" ? value : Math.max(data.length, +key + 1)} things]` : print(value), line: where, why, time: performance.now(), draw: draws });
  if (all.length > 500) all.shift();
};
trace.draw = () => draws++;

/** Prints the last changes, the newest at the end, and returns them. `find` is a part of the name, such as "packed". */
export function lastChanges(limit = 20, find = ""): string {
  const now = performance.now();
  const some = all.filter((entry) => entry.what.includes(find)).slice(-limit);
  const text = some.map((e) => `#${e.id} ${e.what}: ${e.from} -> ${e.to}   at ${e.line}   (${e.why}, ${Math.round(now - e.time)} ms ago, drawn in #${e.draw})`).join("\n");
  console.log(text || "No change yet.");
  return text;
}

/** Keeps every record from now on. The function it returns gives them as text, for a bug report or a test. */
export function recording(state: object): () => string {
  const log = logOf(state);
  log.flush();
  const messages: Message[] = [log.since()];
  log.readers.add((message) => messages.push(message));
  return () => (log.flush(), JSON.stringify(messages));
}

/** Plays a recording into a new state: all of it, or only the first `turns`. Returns how many there are. */
export function replay(state: object, text: string, turns = Infinity): number {
  const log = logOf(state);
  const messages: Message[] = JSON.parse(text);
  for (const [records, to] of messages.slice(0, turns + 1)) {
    log.merge(records);
    log.saw(to);
  }
  return messages.length - 1;
}
