import { appendFileSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { record } from "./changes";
import { equal } from "./equal";
import type { Link } from "./index";
import { isWhole } from "./saved";

/**
 * Keeps the store of a server in a file: `persist(board, "board.jsonl")`, before the first `serve()`. A page hears that its
 * change has arrived only when it is in there. If that fails it throws, now and each time from then on, so the server ends.
 * Its next start knows what is in the file, and the pages send the rest again. Instead of a path: another place to keep it.
 */
export function persist(store: object, path: string | Link): () => void {
  return equal(typeof path === "string" ? file(path) : path, record(store));
}
const file = (path: string): Link => {
  let hear: any, size = 0, length = 0, failed: any;
  return {
    postMessage(data) {
      if (failed) throw failed;
      try {
        if (isWhole(data)) {
          writeFileSync(path + ".new", data + "\n");
          renameSync(path + ".new", path);
          size = length = data.length;
        } else {
          appendFileSync(path, data + "\n");
          length += data.length;
          if (length > 4 * size + 1e6) hear({ data: '{"hi":1}' });
        }
      } catch (e) {
        throw (failed = e);
      }
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      let lines: string[] = [];
      try {
        lines = readFileSync(path, "utf8").split("\n");
      } catch (e: any) {
        if (e.code !== "ENOENT") throw e; // the first start
      }
      const last = lines.pop();
      for (const data of lines) hear({ data });
      if (last) try {
        hear({ data: last });
      } catch {} // the computer went off while it wrote this line
    },
  };
};
