// @vitest-environment node
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../..";
import { persist, serve } from "../../live/server";

/** Something else can happen right before each step that a server does with its file: number of the step, and what happens. safe: so much of it is on the disk in any case. */
const steps = vi.hoisted(() => ({ n: 0, before: new Map<number, () => void>(), names: new Set<string>(), safe: 0 }));
vi.mock("node:fs", async (original) => {
  const fs: any = { ...(await original<typeof import("node:fs")>()) };
  for (const name of ["fstatSync", "openSync", "readFileSync", "readSync", "renameSync", "rmSync", "writeFileSync"]) {
    const real = fs[name];
    fs[name] = (...all: any[]) => {
      const n = steps.n++, then = steps.before.get(n);
      if (then) steps.names.add(name);
      steps.before.delete(n);
      then?.();
      return real(...all);
    };
  }
  fs.fsyncSync = (open: number) => void (steps.safe = fs.fstatSync(open).size);
  return fs;
});

let folder: string, path: string, clock: number, ended: string[];
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "jods-file-"));
  path = join(folder, "list.jsonl");
  clock = Date.now() - 1e7;
  steps.before.clear();
  // What nobody catches ends the process
  const later = queueMicrotask;
  ended = [];
  vi.stubGlobal("queueMicrotask", (fn: () => void) => later(() => {
    try {
      fn();
    } catch (e: any) {
      ended.push(e.message);
    }
  }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});

type Row = { id: string; text?: string };
const server = () => {
  const list = store({ title: "", todos: [] as Row[] }), heard: any[] = [];
  let say: any, error = "";
  persist(list, path);
  serve(list, { send: (text: any) => void heard.push(JSON.parse(text)), close() {}, addEventListener: (type: string, fn: any) => { if (type === "message") say = fn; } } as any);
  say({ data: '{"hi":"","at":0}' });
  return {
    list,
    /** A page connects and says up to where it knows the data of which start. */
    hello(hi = "", at = 0) {
      heard.length = 0;
      say({ data: JSON.stringify({ hi, at }) });
      return heard[0];
    },
    ids: () => list.todos.map((todo) => todo.id).sort().join(" "),
    has: (id: string) => list.todos.some((todo) => todo.id === id),
    /** A page adds this row. Does it hear that this has arrived? */
    add(id: string, text?: string) {
      heard.length = 0;
      try {
        say({ data: JSON.stringify({ ops: [[clock++, "me", ["todos", [id]], { id, text }, clock]] }) });
      } catch (e: any) {
        error = e.message;
      }
      return heard.some((m) => m.ok && !m.no);
    },
    get error() {
      return error;
    },
  };
};
const text = "x".repeat(1e5);
/** Writes so much that all is written anew with the next change, if that has a long text. */
const fill = (s: ReturnType<typeof server>) => {
  for (let k = 0; ; k++) {
    const file = readFileSync(path, "utf8"), whole = file.split("\n").filter((line) => /^\{("hi":1,)?"all":1,/.test(line)).at(-1)!;
    if (file.length + 1.1e5 > 4 * whole.length + 1e6) return;
    expect(s.add("long", text + k)).toBe(true);
  }
};
/** Does `run` once for each step in it: `then` happens right before that one. Gives back how many steps there were. `steps.names` has their names. */
const each = (make: () => { run: () => void; then: () => void; look: (step: number) => void }) => {
  steps.names.clear();
  for (let step = 0; ; step++) {
    rmSync(path, { force: true });
    const { run, then, look } = make();
    let came = false;
    steps.n = 0;
    steps.before.set(step, () => {
      came = true;
      then();
    });
    run();
    steps.before.clear();
    if (!came) return step;
    look(step);
  }
};

describe("the next version of a server starts before the old one ends", () => {
  for (const much of ["", text]) {
    const of = much ? ", and the file is written anew" : "";
    const begin = () => {
      const old = server();
      expect(old.add("1")).toBe(true);
      if (much) fill(old);
      return old;
    };
    it(`keeps what the old one says to have, whenever that comes${of}`, () => {
      let kept = 0;
      const count = each(() => {
        const old = begin();
        let next!: ReturnType<typeof server>, sure = false;
        return {
          run: () => void (next = server()),
          then: () => void (sure = old.add("2", much + "2")),
          look(step) {
            kept += +sure;
            expect(next.add("3"), `step ${step}`).toBe(true); // the new one goes on in any case
            expect(next.has("1"), `step ${step}`).toBe(true);
            if (sure) expect(next.has("2"), `step ${step}`).toBe(true);
            else expect(old.error).toContain("Somebody else has written");
            expect(server().ids(), `step ${step}`).toBe(next.ids()); // the file has all
            expect(old.add("4"), `step ${step}`).toBe(false);
          },
        };
      });
      expect(count).toBeGreaterThan(3);
      expect(kept).toBeGreaterThan(0);
      expect(kept).toBeLessThan(count);
      expect(steps.names).toContain("writeFileSync");
    });
    it(`says to have nothing when the new one starts in the middle of that${of}`, () => {
      each(() => {
        const old = begin();
        let next!: ReturnType<typeof server>, sure = false;
        return {
          run: () => void (sure = old.add("2", much + "2")),
          then: () => void (next = server()),
          look(step) {
            expect(sure, `step ${step}`).toBe(false);
            expect(old.error).toContain("Somebody else has written");
            expect(next.add("3"), `step ${step}`).toBe(true);
            expect(next.has("1"), `step ${step}`).toBe(true);
            expect(server().ids(), `step ${step}`).toBe(next.ids());
            expect(old.add("4"), `step ${step}`).toBe(false);
          },
        };
      });
      expect(steps.names).toContain("writeFileSync");
      expect(steps.names.has("renameSync")).toBe(!!much); // also when the new file was just about to be put in place
    });
  }
  it("two that start at the same time: one of them goes on", () => {
    each(() => {
      let one: any, two: any;
      server().add("1");
      const begin = () => {
        try {
          return server();
        } catch {
          return undefined;
        }
      };
      return {
        run: () => void (one = begin()),
        then: () => void (two = begin()),
        look(step) {
          const sure = [one?.add("2"), two?.add("3")];
          expect(sure.filter(Boolean).length, `step ${step}`).toBe(1);
          expect(server().ids(), `step ${step}`).toContain(sure[0] ? "1 2" : "1");
        },
      };
    });
  });
});

describe("the file", () => {
  it("is right after the computer went off in the middle of a line, wherever that was", () => {
    const first = server();
    first.add("1");
    const before = readFileSync(path).length;
    first.add("2", "ä");
    const all = readFileSync(path);
    for (let cut = before; cut < all.length; cut++) {
      writeFileSync(path, all.subarray(0, cut));
      const again = server(), whole = cut === all.length - 1; // only the end of the line is missing
      expect(again.ids(), `cut at ${cut}`).toBe(whole ? "1 2" : "1");
      expect(again.add("3")).toBe(true);
      expect(server().ids(), `cut at ${cut}, once more`).toBe(whole ? "1 2 3" : "1 3");
      expect(server().ids(), `cut at ${cut}, twice more`).toBe(whole ? "1 2 3" : "1 3");
    }
  });
  it("has the last start also when the computer went off, so a page that knows that one gets everything anew", () => {
    clock = Date.now() + 5e4; // the clock of this page is a bit ahead. So each start takes the number after its change
    server().add("1");
    const before = readFileSync(path).length;
    steps.safe = 0;
    const second = server();
    expect(second.add("2")).toBe(true);
    const { at, ops: [[, name]] } = second.hello();
    expect(second.hello(name, at).ops).toEqual([]);
    writeFileSync(path, readFileSync(path).subarray(0, Math.max(before, steps.safe)));
    const { ops } = server().hello(name, at);
    expect(ops[0][2]).toEqual([]); // the first change is the whole of that start
    expect(ops[0][1]).not.toBe(name);
    expect(JSON.stringify(ops)).not.toContain('["2"]');
  });
  it("is right when the other server was killed in the middle of a line, and this one runs already", () => {
    server().add("1");
    const next = server();
    appendFileSync(path, '{"sure":[[17,"me",["todos",["2"]],{"id"');
    expect(next.add("3")).toBe(true);
    expect(next.add("4")).toBe(true);
    expect(server().ids()).toBe("1 3 4");
  });
  it("does not start with a line that is damaged in the middle, and leaves it as it is", () => {
    const first = server();
    for (const id of ["1", "2", "3"]) first.add(id);
    const lines = readFileSync(path, "utf8").split("\n"), at = lines.findIndex((line) => line.includes('"2"'));
    lines[at] = lines[at].slice(0, 20);
    writeFileSync(path, lines.join("\n"));
    expect(() => server()).toThrow(`[jods] Line ${at + 1} of "${path}" is damaged.`);
    expect(readFileSync(path, "utf8")).toBe(lines.join("\n"));
  });
  it("comes again when somebody has deleted it, with all that is in the store", () => {
    const first = server();
    for (const id of ["1", "2"]) first.add(id);
    rmSync(path);
    expect(first.add("3")).toBe(true);
    expect(server().ids()).toBe("1 2 3");
  });
  it("has what the pages were told to be saved, also when somebody has changed it by hand meanwhile", () => {
    const first = server(), before = readFileSync(path, "utf8");
    first.list.title = "Party";
    for (const id of ["1", "2"]) first.add(id);
    writeFileSync(path, before.replaceAll('"title":""', '"title":"Picnic"')); // an editor that had opened it before
    expect(first.add("3")).toBe(true);
    expect(server().ids()).toBe("1 2 3");
    expect(server().list.title).toBe("Party");
  });
  it("ends the server when it cannot be written, also when the server itself has changed something", async () => {
    const first = server();
    first.add("1");
    rmSync(folder, { recursive: true });
    first.list.title = "Party";
    await new Promise((done) => setTimeout(done, 5));
    expect(ended).toHaveLength(1);
    expect(ended[0]).toContain("ENOENT");
    expect(first.add("2")).toBe(false);
  });
});
