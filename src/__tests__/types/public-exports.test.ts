import { describe, expect, it } from "vitest";
import * as main from "../../index";
import * as persist from "../../persist";
import * as persistFilter from "../../persist/filter";
import * as syncProtect from "../../sync/protect";
import * as diffEntry from "../../diff";

// A new public name is a decision, not a side effect of `export *`.
describe("public exports", () => {
  it("jods", () => {
    expect(Object.keys(main).sort()).toEqual([
      "computed",
      "flush",
      "isComputed",
      "json",
      "onUpdate",
      "store",
    ]);
  });

  it("jods/diff", () => {
    expect(Object.keys(diffEntry).sort()).toEqual(["diff"]);
  });

  it("jods/persist", () => {
    expect(Object.keys(persist).sort()).toEqual([
      "ALWAYS_PERSIST",
      "NEVER_PERSIST",
      "clearPersisted",
      "defaultErrorHandler",
      "getPersistMeta",
      "getPersisted",
      "isPersistAvailable",
      "isPersistStorage",
      "isPersisted",
      "persist",
    ]);
  });

  it("jods/persist/filter", () => {
    expect(Object.keys(persistFilter).sort()).toEqual([
      "ALWAYS_PERSIST",
      "NEVER_PERSIST",
      "filter",
    ]);
  });

  it("jods/sync/protect", () => {
    expect(Object.keys(syncProtect).sort()).toEqual(["protect"]);
  });
});
