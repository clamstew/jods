import { describe, expect, it } from "vitest";
import * as main from "../../index";
import * as live from "../../live";
import * as server from "../../live/server";
import * as diffEntry from "../../diff";

// A new public name is a decision, not a side effect of `export *`.
describe("public exports", () => {
  it("jods", () => {
    expect(Object.keys(main).sort()).toEqual([
      "computed",
      "flush",
      "isComputed",
      "json",
      "listOf",
      "onUpdate",
      "store",
    ]);
  });

  it("jods/diff", () => {
    expect(Object.keys(diffEntry).sort()).toEqual(["diff"]);
  });

  it("jods/live and jods/live/server", () => {
    expect(Object.keys(live).sort()).toEqual(["persist", "sync"]);
    expect(Object.keys(server).sort()).toEqual(["persist", "serve"]);
  });
});
