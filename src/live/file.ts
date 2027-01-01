import { closeSync, fstatSync, fsyncSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { Store } from "../core/store";
import { record } from "./changes";
import { equal } from "./equal";
import type { Link } from "./index";
import { isWhole, quiet } from "./saved";

/**
 * Keeps the store of a server in a file: `persist(board, "board.jsonl")`, before the first `serve()`. A page hears that its
 * change has arrived only when it is in there. If that fails it throws, now and each time from then on, so the server ends.
 * Its next start knows what is in the file, and the pages send the rest again. It is the same when a second server starts with
 * this file, for example the next version. Instead of a path: another place to keep it.
 */
export function persist(store: Store<any>, path: string | Link): () => void {
  const r = record(store), end = equal(typeof path === "string" ? file(path) : path, r), { tell } = r;
  r.tell = (...change) => {
    try {
      tell(...change);
    } catch (e) {
      // When the server itself has changed something, the store would only print this error, and go on with what is nowhere saved
      queueMicrotask(() => {
        throw e;
      });
      throw e;
    }
  };
  return end;
}
const file = (path: string): Link => {
  // me: who writes here. The first line of a server says that at its end: from then on it has the file. ours: we have it. others: who had it before
  // from: up to here we have read. known: so long it was, and tail is its end. What is between them is no line: the computer went off while it wrote that
  const me = Math.random().toString(36).slice(2), others = new Set<string>(), next = (who = me) => `${path}.${who}.new`;
  let hear: any, from = 0, known = 0, tail = Buffer.from(""), size = 0, ours = false, failed: any;
  const long = () => size > 0 && from > 4 * size + 1e6;
  const taken = () => Error(`[jods] Somebody else has written "${path}". Does a second server use it? Only one at a time can keep a store in it.`);
  const learn = (all: Buffer) => (tail = Buffer.from(all.subarray(-99)));
  /** Hears what is new in the file. Gives back whether all has to be written again. */
  const read = (): unknown => {
    const all = readFileSync(path), other = !all.subarray(known - tail.length, known).equals(tail);
    if (other) from = 0;
    const lines = all.subarray(from).toString().split("\n"), who = lines.map((line) => isWhole(line) && /"by":"(\w+)"}$/.exec(line)?.[1]), at = who.indexOf(me);
    let bad = 0;
    lines.forEach((data, i) => {
      if (!data) return;
      // A line that nobody can read was torn: then it is the last one, or a start came right after it
      if (bad && !isWhole(data)) throw ours ? taken() : Error(`[jods] Line ${bad} of "${path}" is damaged.`);
      if (who[i] && who[i] !== me) {
        if (i > at && (ours || at >= 0)) throw taken();
        others.add(who[i] as string);
      }
      bad = 0;
      try {
        hear({ data: quiet(data) });
      } catch {
        bad = i + 1;
      }
    });
    ours ||= at >= 0;
    from = all.lastIndexOf("\n") + 1;
    known = all.length;
    learn(all);
    return other || bad;
  };
  /** Puts what is written anew in the place of the file. A server that starts now has taken it away */
  const move = (): boolean => {
    try {
      renameSync(next(), path);
      return true;
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
      return false;
    }
  };
  return {
    postMessage(data) {
      if (failed) throw failed;
      const whole = isWhole(data), anew = whole && long();
      try {
        // The next version of a server can start while the one before it still runs. So a start only adds a line with all. The one before sees it when it has
        // written the next change, and ends: no page hears that this one has arrived, so they bring it to us. What it wrote before our line, we read here
        const line = Buffer.from((known > from && !anew ? "\n" : "") + (anew || !ours ? `${data.slice(0, -1)},"by":"${me}"}` : data) + "\n");
        const open = openSync(path, "a+");
        // A line with all counts more than what is before it. So first look if the next server has started since: what its pages have changed is not in this one
        if (whole && ours && fstatSync(open).size !== known) {
          closeSync(open);
          read();
          return hear({ data: '{"hi":1}' });
        }
        const to = anew ? openSync(next(), "w") : open, end = Buffer.alloc(tail.length);
        writeFileSync(to, line);
        if (whole) {
          fsyncSync(to); // A start has to be on the disk before a page hears of it. If it got lost, the next one could take the same name, and that page would think that it knows all
          if (anew) closeSync(to);
          size = line.length;
          for (const who of others) rmSync(next(who), { force: true }); // from here on they can not put a file in the place of this one either
        }
        if (known) readSync(open, end, 0, end.length, known - end.length);
        const { size: now, nlink } = fstatSync(open); // no link: another file is in this place now
        closeSync(open);
        if (nlink === 0 || now !== known + (anew ? 0 : line.length) || !end.equals(tail) || (anew && !move())) {
          if (read() || whole) return hear({ data: '{"hi":1}' });
        } else {
          from = known = anew ? size : now;
          learn(line);
          ours = true;
          others.clear();
        }
        if (long()) hear({ data: '{"hi":1}' });
      } catch (e: any) {
        if (anew) rmSync(next(), { force: true });
        throw (failed = e);
      }
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      try {
        read();
      } catch (e: any) {
        if (e.code !== "ENOENT") throw e; // the first start
      }
    },
  };
};
