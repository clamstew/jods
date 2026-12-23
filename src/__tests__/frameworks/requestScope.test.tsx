// @vitest-environment node
/** @jsxImportSource react */
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import * as rr from "react-router";
import * as remixReact from "@remix-run/react";
import { createRequestHandler as remixHandler } from "@remix-run/node";
import * as jodsRemix from "../../remix-integration";
import * as jodsRouter from "../../react-router-integration";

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
  },
};

function server(lib: string, loader: any, Page: any) {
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
});
