import { describe, expect, it } from "vitest";
import * as main from "../../index";
import * as persist from "../../persist";
import * as reactRouter from "../../react-router-integration";
import * as remix from "../../remix-integration";

// A new public name is a decision, not a side effect of `export *`.
describe("public exports", () => {
  it("jods", () => {
    expect(Object.keys(main).sort()).toEqual([
      "computed",
      "diff",
      "isComputed",
      "json",
      "onUpdate",
      "store",
    ]);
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

  it("jods/react-router and jods/remix hide the core object", () => {
    for (const entry of [reactRouter, remix]) {
      expect(entry).not.toHaveProperty("JodsCore");
      expect(entry).toHaveProperty("store");
      expect(entry).toHaveProperty("computed");
      expect(entry).toHaveProperty("defineStore");
    }
  });
});
