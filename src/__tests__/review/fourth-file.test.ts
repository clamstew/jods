// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { flush, json, store, type Store } from "../..";
import { persist, serve } from "../../live/server";

it("a server to which nobody has come yet, and one that started after it with the same file: what the second one has said yes to stays", () => {
  const folder = mkdtempSync(join(tmpdir(), "jods-file-")), now = Date.now();
  vi.stubGlobal("queueMicrotask", () => {}); // it throws in there what ends the process
  const start = () => {
    const s: any = store({ title: "", n: 0 });
    persist(s, join(folder, "list.jsonl"));
    return s;
  };
  const page = (s: Store<any>) => {
    const said: any[] = [];
    let hear: any;
    serve(s, { readyState: 1, send: (text: string) => void said.push(JSON.parse(text)), addEventListener: (type: string, fn: any) => type === "message" && (hear = fn) } as any);
    return { said, tell: (m: object) => (hear({ data: JSON.stringify(m) }), flush()) };
  };
  try {
    const first = start(), second = start(), ann = page(second);
    ann.tell({ hi: 1 });
    ann.tell({ ops: [[now, "ann", ["title"], "from Ann"]] });
    expect(ann.said.at(-1)).toMatchObject({ ok: 1 });
    expect(() => page(first)).toThrow("Somebody else has written"); // and it has written nothing that counts for the second one
    ann.tell({ ops: [[now + 1, "ann", ["n"], 1]] });
    expect([json(second), json(start())]).toEqual(Array(2).fill({ title: "from Ann", n: 1 }));
  } finally {
    vi.unstubAllGlobals();
    rmSync(folder, { recursive: true });
  }
});
