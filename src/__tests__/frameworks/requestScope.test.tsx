// @vitest-environment node
/** @jsxImportSource react */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import * as rr from "react-router";
import * as remixReact from "@remix-run/react";
import { createRequestHandler as remixHandler } from "@remix-run/node";
import * as jodsRemix from "../../remix-integration";
import * as jodsRouter from "../../react-router-integration";
import { computed, json } from "../../index";

// One server process, two users at once (#274). There is no `document` here,
// as on a real server, and pages render through each framework's own handler.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const userOf = (request: Request) =>
  new URL(request.url).searchParams.get("u") ?? "";
const get = (u: string) => new Request(`http://x/?u=${u}`);
const post = (u: string, handler: string, fields = {}) => {
  const body = new FormData();
  body.set("_jods_handler", handler);
  for (const [k, v] of Object.entries(fields)) body.set(k, v as string);
  return new Request(`http://x/?u=${u}`, { method: "POST", body });
};

const manifest = {
  version: "1",
  url: "/m.js",
  entry: { module: "/e.js", imports: [] },
  routes: {
    root: { id: "root", path: "", module: "/r.js", hasLoader: true },
    child: {
      id: "child",
      parentId: "root",
      index: true,
      module: "/c.js",
      hasLoader: true,
    },
  },
};

function server(
  lib: string,
  loader: any,
  Page: any,
  childLoader: any = () => null
) {
  const isRemix = lib === "remix";
  const Entry: any = isRemix ? remixReact.RemixServer : rr.ServerRouter;
  const build: any = {
    assets: manifest,
    assetsBuildDirectory: "",
    publicPath: "/",
    future: {},
    ssr: true,
    isSpaMode: false,
    prerender: [],
    routeDiscovery: { mode: "initial" },
    routes: {
      root: { id: "root", path: "", module: { default: Page, loader } },
      child: {
        id: "child",
        parentId: "root",
        index: true,
        module: { default: () => null, loader: childLoader },
      },
    },
    entry: {
      module: {
        default: (request: Request, status: number, _h: any, context: any) =>
          new Response(
            renderToString(<Entry context={context} url={request.url} />),
            { status }
          ),
      },
    },
  };
  const handle: any = (isRemix ? remixHandler : rr.createRequestHandler)(
    build,
    "production"
  );
  return async (u: string) => {
    const html = await (await handle(get(u))).text();
    return /<main>(.*?)<\/main>/.exec(html)?.[1].replace(/<!-- -->/g, "");
  };
}

describe.each([
  ["remix", jodsRemix as any],
  ["react-router", jodsRouter as any],
])("jods/%s on a server with overlapping requests", (lib, jods) => {
  const defineUser = (extra = {}) =>
    jods.defineStore({
      name: "user",
      schema: { parse: (x: any) => x },
      defaults: { name: "", cards: [] as string[], prefs: { tags: [] } },
      handlers: {
        rename: async ({ current, form }: any) => {
          await wait(5);
          return { ...current, name: form.get("name") };
        },
        // Changes `current` in place, which must not reach the defaults
        tag: ({ current, form }: any) => {
          const next = structuredClone(current);
          next.prefs.tags.push(form.get("tag"));
          return next;
        },
      },
      ...extra,
    });

  // Alice has a card. Bob's loader does not mention cards at all.
  const loader = async ({ request }: { request: Request }) => {
    const u = userOf(request);
    await wait(u === "alice" ? 5 : 15);
    return u === "alice" ? { name: "alice", cards: ["4242"] } : { name: u };
  };

  it("keeps loader results apart", async () => {
    const user = defineUser({ loader });
    const load = jods.withJods([user], () => wait(20));
    const [a, b] = await Promise.all([
      load({ request: get("alice") }),
      load({ request: get("bob") }),
    ]);
    expect(a.__jods.user).toMatchObject({ name: "alice", cards: ["4242"] });
    expect(b.__jods.user).toMatchObject({ name: "bob", cards: [] });
  });

  it("gives a handler the state of the user who sent the form", async () => {
    const user = defineUser({ loader });
    const [a, b] = await Promise.all([
      user.action({ request: post("alice", "rename", { name: "Alice" }) }),
      user.action({ request: post("bob", "rename", { name: "Bob" }) }),
    ]);
    expect(a.user).toMatchObject({ name: "Alice", cards: ["4242"] });
    expect(b.user).toMatchObject({ name: "Bob", cards: [] });
  });

  it("does not carry an action over to a later request", async () => {
    const user = defineUser();
    await user.action({ request: post("alice", "rename", { name: "Alice" }) });
    await user.action({ request: post("alice", "tag", { tag: "vip" }) });
    expect((await user.loader({ request: get("bob") })).user).toEqual({
      name: "",
      cards: [],
      prefs: { tags: [] },
    });
  });

  it.each(["useJodsStore", "useJods", "useOptimisticUpdate"])(
    "renders each user's own data with %s",
    async (hook) => {
      const user = defineUser({ loader });
      const Page = () => {
        const s =
          hook === "useJods"
            ? jods.useJods(user, "rename").stores
            : jods[hook](user, "rename", () => ({}));
        return (
          <main>
            {s.name}:{s.cards.join()}
          </main>
        );
      };
      // The last loader finishes long before the first page renders
      const load = jods.withJods([user], ({ request }: any) =>
        wait(userOf(request) === "alice" ? 40 : 1).then(() => ({}))
      );
      const page = server(lib, load, Page);
      expect(await Promise.all([page("alice"), page("bob")])).toEqual([
        "alice:4242",
        "bob:",
      ]);
    }
  );

  it("renders data from a store's own loader, and defaults without one", async () => {
    const user = defineUser({ loader });
    const Page = () => <main>{jods.useJodsStore(user).name || "none"}</main>;
    expect(await server(lib, user.loader, Page)("alice")).toBe("alice");
    expect(await server(lib, () => ({}), Page)("alice")).toBe("none");
  });

  it("throws when server code uses the shared store", () => {
    const user = defineUser();
    const error = /"user" store is shared by all requests/;
    expect(() => user.getState()).toThrow(error);
    expect(() => user.setState({ name: "alice" })).toThrow(error);
    expect(() => user.store.name).toThrow(error);
    expect(() => (user.store.name = "alice")).toThrow(error);
    expect(() => jods.getJodsSnapshot([user])).toThrow(error);
    expect(() =>
      jods.rehydrateClient({ user: { name: "alice" } }, [user])
    ).toThrow(error);
    expect(() => jods.rehydrateClient({}, [user])).toThrow(error);
  });

  it("gives every request its own persisted store", async () => {
    const saved: any = { alice: { name: "alice", admin: true } };
    const persisted = jods.createPersistedStore({
      initialState: { name: "", admin: false },
      storage: {
        getState: async (request: Request) => {
          await wait(5);
          return saved[userOf(request)] ?? { name: userOf(request) };
        },
      },
    });
    const [a, b] = await Promise.all([
      persisted.getState(get("alice")),
      persisted.getState(get("bob")),
    ]);
    expect(a).toMatchObject({ name: "alice", admin: true });
    expect(b).toMatchObject({ name: "bob", admin: false });
    expect(() => persisted.store.name).toThrow(/shared by all requests/);
    await expect(
      persisted.persistState(new Response(), persisted.store)
    ).rejects.toThrow(/shared by all requests/);
  });

  it("gives each request its own nested initial state and computed values", async () => {
    const persisted = jods.createPersistedStore({
      initialState: {
        name: "",
        prefs: { tags: [] as string[], seen: new Map([["fn", () => 1]]) },
        view: {
          hello: computed(function (this: any) {
            return `hello ${this?.name}`;
          }),
        },
      },
      storage: {
        getState: async (request: Request) => ({ name: userOf(request) }),
      },
    });
    const a = await persisted.getState(get("alice"));
    a.prefs.tags.push("vip");
    a.prefs.seen.set("card", () => 2);
    expect(a.view.hello).toBe("hello alice");
    const b = await persisted.getState(get("bob"));
    expect(b.prefs.tags).toEqual([]);
    expect([...b.prefs.seen.keys()]).toEqual(["fn"]);
    expect(JSON.stringify(json(b))).not.toContain("alice");
    expect(b.view.hello).toBe("hello bob");
  });

  it("copies stored state that a storage handler shares", async () => {
    const empty = { docs: [] as string[] };
    const persisted = jods.createPersistedStore({
      initialState: { docs: [] },
      storage: { getState: async () => empty },
    });
    (await persisted.getState(get("alice"))).docs.push("private");
    expect((await persisted.getState(get("bob"))).docs).toEqual([]);
  });

  it("gives each loader call its own nested computed values", async () => {
    const user = defineUser({
      loader,
      defaults: {
        name: "",
        view: {
          hello: computed(function (this: any) {
            return `hello ${this?.name}`;
          }),
        },
        banner: computed(function (this: any) {
          return this.view.hello;
        }),
      },
    });
    const a = await user.loader({ request: get("alice") });
    expect(a.user.banner).toBe("hello alice");
    const b = await user.loader({ request: get("bob") });
    expect(JSON.stringify(b)).not.toContain("alice");
  });

  it("does not take other loader data with the store's name for its state", async () => {
    const user = defineUser({ loader });
    const Page = () => <main>{jods.useJodsStore(user).name || "none"}</main>;
    const other = () => ({ user: { name: "someone else" } });
    expect(await server(lib, other, Page)("alice")).toBe("none");
    expect(await server(lib, user.loader, Page, other)("alice")).toBe("alice");
    expect(
      await server(lib, jods.withJods([user]), Page, other)("alice")
    ).toBe("alice");
    // The loader's result still counts when a route adds data to it
    const more = async (args: any) => ({
      ...(await user.loader(args)),
      posts: [],
    });
    expect(await server(lib, more, Page)("alice")).toBe("alice");
  });

  it("renders the state from the deepest route", async () => {
    const user = defineUser({ loader });
    const Page = () => <main>{jods.useJodsStore(user).name}</main>;
    const deep = defineUser({ loader: () => ({ name: "deep" }) });
    for (const root of [user.loader, jods.withJods([user])])
      for (const child of [deep.loader, jods.withJods([deep])])
        expect(await server(lib, root, Page, child)("alice")).toBe("deep");
  });

  it("only shows an app the state in withJods() data", async () => {
    const user = defineUser({ loader });
    const data = await jods.withJods([user])({ request: get("bob") });
    expect(Object.keys(data.__jods)).toEqual(["user"]);
  });

  it("serializes the store from useJods(), and still rejects writes", async () => {
    const user = defineUser({ loader });
    let write: any;
    const Page = () => {
      const { stores } = jods.useJods(user);
      const many = jods.useJods([user]).stores;
      write = () => (stores.store.name = "x");
      const name = JSON.parse(JSON.stringify(stores)).store.name;
      return (
        <main>
          {name},{JSON.parse(JSON.stringify(many)).user.store.name}
        </main>
      );
    };
    expect(await server(lib, user.loader, Page)("alice")).toBe("alice,alice");
    expect(write).toThrow(/shared by all requests/);
  });

  it("reports the shared store from inside a storage handler", async () => {
    const persisted = jods.createPersistedStore({
      initialState: { name: "" },
      storage: {
        getState: async () => ({ name: persisted.store.name }),
        setState: async () => new Response(persisted.store.name),
      },
    });
    const error = /shared by all requests/;
    await expect(persisted.getState(get("alice"))).rejects.toThrow(error);
    await expect(persisted.persistState(new Response(), {})).rejects.toThrow(
      error
    );
  });

  it("rejects the shared store in persistState() in the built package", async () => {
    const dist = resolve(__dirname, `../../../dist/${lib}.js`);
    if (!existsSync(dist)) return;
    const built = await import(/* @vite-ignore */ pathToFileURL(dist).href);
    const persisted = built.createPersistedStore({ initialState: {} });
    await expect(
      persisted.persistState(new Response(), persisted.store)
    ).rejects.toThrow(/shared by all requests/);
  });
});
