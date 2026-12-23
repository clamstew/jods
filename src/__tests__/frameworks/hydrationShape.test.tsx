/** @jsxImportSource react */
import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import * as jodsRemix from "../../remix-integration";
import * as jodsRouter from "../../react-router-integration";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([
  ["remix", jodsRemix as any],
  ["react-router", jodsRouter as any],
])("jods/%s hydration", (_lib, jods) => {
  it("renders the same store keys on the server and in the browser", async () => {
    const define = () =>
      jods.defineStore({
        name: "user",
        schema: { parse: (x: any) => x },
        defaults: { name: "guest", cards: [] },
      });
    const Page = ({ user }: any) => (
      <pre>{JSON.stringify(jods.useJodsStore(user))}</pre>
    );
    vi.stubGlobal("document", undefined); // the server
    const html = renderToString(<Page user={define()} />);
    vi.unstubAllGlobals();

    const el = document.createElement("div");
    el.innerHTML = html;
    const errors: unknown[] = [];
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    await act(async () => {
      hydrateRoot(el, <Page user={define()} />, {
        onRecoverableError: (e) => errors.push(e),
      });
    });
    quiet.mockRestore();
    expect(errors).toEqual([]);
    expect(el.textContent).toBe('{"name":"guest","cards":[]}');
  });
});
