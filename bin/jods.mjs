#!/usr/bin/env node
// npx jods todo-app.js: opens a page with <todo-app> from one file. `sync(todos, "/live")` finds its server here, and what is shared is kept in .jods/
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, watch, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import * as node from "node:module";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { store } from "jods";
import { persist, serve } from "jods/live/server";
import { accept } from "./websocket.mjs";

const help = `npx jods todo-app.js     opens a page with <todo-app>

  --port 3000               another port. PORT=3000 does the same
  --host                    for others too, for example your phone. Everybody who reaches it can read and change everything
  --name todo.example.com   the same, with this name
  --data .jods              the folder for what is shared
  --agents                  agents can work in it too, over MCP. What they change waits for a yes in the page

An index.html and a todo-app.css next to it are used. NODE_ENV=production leaves out the help for development.`;
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
const end = (text) => {
  console.error(text);
  process.exit(1);
};
const given = option("--port") ?? process.env.PORT, data = option("--data"), called = option("--name"), others = called || args.includes("--host"), helped = args.includes("--agents"), [file] = args.filter((arg) => !arg.startsWith("-"));
if (!file) end(help);
if (!existsSync(file)) end(`There is no ${resolve(file)}`);
const folder = dirname(resolve(file)), app = basename(file), name = basename(file, extname(file)), dev = process.env.NODE_ENV !== "production";

// ---- The page and its files

const own = fileURLToPath(new URL("../", import.meta.url)), here = "http://here";
const address = (text, base) => {
  try {
    return new URL(text, base);
  } catch {
    return undefined;
  }
};
const script = "text/javascript; charset=utf-8", types = {
  ".js": script, ".mjs": script, ".ts": script, ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".wasm": "application/wasm",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".mp4": "video/mp4",
};
/** `jods/html` -> its file for browsers. The development build says what is wrong. */
const built = (to) => (typeof to === "string" ? to : built(to.import ?? ((dev && to.development) || to.default)));
const imports = Object.fromEntries(Object.entries(JSON.parse(readFileSync(own + "package.json", "utf8")).exports).map(([path, to]) => [path.replace(".", "jods"), built(to).replace("./dist/", "/@jods/")]));
/** The file for an address of the page, if there is one. Nothing outside of the folder, and nothing that begins with a dot, for example .env. */
const find = (path) => {
  const parts = decodeURIComponent(path).slice(1).split(/[/\\]/), at = parts[0] === "@jods" ? join(own, "dist", ...parts.slice(1)) : join(folder, ...parts);
  return parts.every((part) => part && !part.startsWith(".")) && types[extname(at)] && existsSync(at) && statSync(at).isFile() ? at : undefined;
};
const named = /["'`(=]([^"'`()\s?#=>]+\.\w+|jods[\w/-]*)(?:[?#][^"'`()\s>]*)?["'`)\s>]/g, atOnce = /(?:from|import)\s*["']([^"']+)["']/g;
/** The files of the app: the first ones, what they name, and what those name. how: every name, or only what is imported at once */
const files = (how = named) => {
  const all = new Set([`/${app}`, "/index.html", `/${name}.css`].filter(find));
  for (const path of all) {
    if (!/\.(m?js|ts|css|html)$/.test(path)) continue;
    for (const [, to] of readFileSync(find(path), "utf8").matchAll(how)) {
      // import("./part.js") begins at the file, fetch("data.json") at the page
      const next = [address(imports[to] ?? to, here + path), !path.startsWith("/@jods/") && address(to, here)];
      for (const url of next) if (url?.origin === here && find(url.pathname)) all.add(url.pathname);
    }
  }
  return all;
};
const page = () => {
  const head = `<script type="importmap">${JSON.stringify({ imports })}</script>
${[...files(atOnce)].filter((path) => types[extname(path)] === script).map((path) => `<link rel="modulepreload" href="${path}">`).join("\n")}
<script>
  // Browsers have this only for https and localhost. A row needs its id on a phone too
  crypto.randomUUID ??= () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  ${dev ? `new EventSource("/@changes").onmessage = () => location.reload();` : `navigator.serviceWorker?.register("/@offline.js");`}
</script>
${helped ? `<script type="module" src="/@agents.js"></script>\n` : ""}`, mine = join(folder, "index.html");
  if (existsSync(mine)) return readFileSync(mine, "utf8").replace(/<script|$/i, (first) => head + first);
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${name}</title>
${find("/favicon.ico") ? "" : `<link rel="icon" href="data:,">\n`}${existsSync(join(folder, name + ".css")) ? `<link rel="stylesheet" href="/${name}.css">\n` : ""}${head}<script type="module" src="/${app}"></script>
${name.includes("-") ? `<${name}></${name}>` : ""}`;
};
/** The page opens without the server too, with what it had the last time */
const offline = () => `const kept = caches.open("jods"), files = ${JSON.stringify(["/", ...files()])};
addEventListener("install", (event) => event.waitUntil(kept.then((all) => all.addAll(files)).then(() => skipWaiting())));
addEventListener("activate", (event) => event.waitUntil(clients.claim()));
addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(location.origin + "/")) return;
  const last = async () => (await (await kept).match(request)) ?? (request.mode === "navigate" ? (await kept).match("/") : undefined);
  const now = fetch(request).then(async (answer) => {
    if (answer.status === 200) (await kept).put(request, answer.clone()).catch(() => {});
    return answer;
  });
  const late = new Promise((later) => setTimeout(later, 3000)).then(last).then((it) => it ?? now);
  event.respondWith(Promise.race([now, late]).catch(async () => (await last()) ?? Response.error()));
});
`;
const read = (at) => {
  if (extname(at) !== ".ts") return readFileSync(at);
  if (!node.stripTypeScriptTypes) throw new Error("A .ts file needs Node 22.13 or newer");
  return node.stripTypeScriptTypes(readFileSync(at, "utf8"));
};

// ---- A page loads again when one of its files changes

const pages = new Set(), loaded = new Set([join(folder, "index.html"), join(folder, name + ".css")]), watched = new Set();
let soon;
const look = (at) => {
  loaded.add(at);
  if (!dev || watched.has(dirname(at)) || at.startsWith(own + "dist")) return;
  watched.add(dirname(at));
  watch(dirname(at), (_, changed) => {
    if (!loaded.has(join(dirname(at), changed ?? ""))) return;
    clearTimeout(soon);
    soon = setTimeout(() => pages.forEach((one) => one.write("data: \n\n")), 50);
  }).on("error", (error) => console.error(error.message));
};

// ---- What is shared: one store for each address. It begins empty, and takes over what the first page begins with

const kept = resolve(data ?? join(folder, ".jods")), rooms = new Map(), nameOf = (path) => encodeURIComponent(path.slice(1));
const room = (path) => {
  if (rooms.has(path)) return rooms.get(path);
  mkdirSync(kept, { recursive: true });
  if (!data) writeFileSync(join(kept, ".gitignore"), "*\n");
  const shared = store({});
  persist(shared, join(kept, nameOf(path) + ".jsonl"));
  rooms.set(path, shared);
  return shared;
};
/** Those that somebody opened before count too: they are in the folder. */
const names = () => [...new Set([...rooms.keys(), ...(existsSync(kept) ? readdirSync(kept) : []).filter((one) => one.endsWith(".jsonl")).map((one) => "/" + decodeURIComponent(one.slice(0, -6)))])];
/** The app as text, for agents: its files, without those of jods */
const code = () => {
  const all = [...files()].filter((path) => types[extname(path)] === script && !path.startsWith("/@jods/"));
  return all.map((path) => (all.length > 1 ? `// ---- ${path.slice(1)}\n` : "") + readFileSync(find(path), "utf8")).join("\n");
};
const waiting = join(kept, "agents.json"), helpers = helped && (await import("./agents.mjs")).agents({
  names, room, code,
  url: () => `http://localhost:${port}`,
  version: JSON.parse(readFileSync(own + "package.json", "utf8")).version,
  kept: {
    read: () => (existsSync(waiting) ? readFileSync(waiting, "utf8") : undefined),
    write(text) {
      writeFileSync(waiting + "~", text);
      renameSync(waiting + "~", waiting);
    },
  },
});

// ---- The server

/** Another website in the same browser must not reach this one, also not with a name of its own that leads here. */
const known = (url) => {
  const name = address(url)?.hostname.replace(/^\[|\]$/g, "");
  return !!name && (name === "localhost" || name === called || isIP(name) > 0 || (others && name.endsWith(".local")));
};
/** A program says no origin. A proxy can have another name for this than the page. */
const friend = ({ host, origin }) => {
  const from = address(origin);
  return !origin || (from && (from.host === host || from.hostname === called));
};
const server = createServer((request, answer) => {
  const say = (code, text, type = "text/plain; charset=utf-8") => {
    const small = text.length > 1000 && /gzip/.test(request.headers["accept-encoding"]) && /text|json|svg|wasm/.test(type);
    return answer.writeHead(code, { "content-type": type, "cache-control": "no-store", ...(small && { "content-encoding": "gzip" }) }).end(small ? gzipSync(text) : text);
  };
  const path = address(request.url, here)?.pathname;
  if (!path || !known(`http://${request.headers.host}`)) return say(403, "Not with this name. See --name");
  if (helped && path === "/@agents.js") return say(200, readFileSync(own + "bin/waiting.js"), script);
  if (helped && /^\/(mcp|@agents)(\/|$)/.test(path)) {
    if (!friend(request.headers)) return say(403, "Not from another website");
    if (request.method !== "POST") return say(405, "Only POST");
    let text = "";
    return request.setEncoding("utf8").on("data", (more) => (text += more).length > 1e6 && request.destroy()).on("end", async () => {
      try {
        if (path.startsWith("/@")) {
          helpers.decide(path.slice(8), JSON.parse(text));
          return answer.writeHead(204).end();
        }
        const [code, data, sent] = await helpers.mcp(path.slice(4), text);
        if (sent) answer.on("finish", sent);
        return data ? say(code, JSON.stringify(data), "application/json") : answer.writeHead(code).end();
      } catch (error) {
        return say(400, error.message);
      }
    });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return say(405, "Only GET");
  if (path === "/@offline.js") return say(200, offline(), script);
  if (path === "/@changes") {
    answer.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" }).write("\n");
    pages.add(answer);
    return answer.on("close", () => pages.delete(answer));
  }
  try {
    // Every address is the same page: sync(board, location.pathname) gives each its own board
    if (!extname(path) && !/\/[.@]/.test(path)) return say(200, page(), types[".html"]);
    const at = find(path);
    // Pictures, fonts and sounds: their names are often made from pieces
    if (!at || !(path.startsWith("/@jods/") || /^(image|font|audio|video)/.test(types[extname(at)]) || files().has(path))) {
      if (at) console.error(`${path} is there, but no file of the app names it, so nobody gets it`);
      return say(404, "Not found");
    }
    look(at);
    return say(200, read(at), types[extname(at)]);
  } catch (error) {
    console.error(`${path}: ${error.message}`);
    return say(500, error.message);
  }
});
server.on("upgrade", (request, tcp, first) => {
  const { host, "sec-websocket-key": key } = request.headers, path = address(request.url, here)?.pathname;
  tcp.on("error", () => {}); // a page that goes away must not end the server
  if (!path || !key || !known(`http://${host}`) || !friend(request.headers)) return tcp.end("HTTP/1.1 403 Forbidden\r\n\r\n");
  if (nameOf(path).length > 200) return tcp.end("HTTP/1.1 404 Not Found\r\n\r\n");
  tcp.setNoDelay(true).setKeepAlive(true, 3e4).setTimeout(0);
  if (first.length) tcp.unshift(first);
  if (helped && path.startsWith("/@agents/")) return helpers.page(accept(tcp, key), path.slice(8));
  return serve(room(path), accept(tcp, key));
});
let port = +(given ?? 3000);
const listen = () => server.listen(port, others ? undefined : "localhost");
server.on("error", (error) => {
  if (error.code !== "EADDRINUSE") return end(error.message);
  if (given || port > 3020) return end(`Something else is on port ${port}`);
  port++;
  return listen();
});
server.on("listening", () => {
  ({ port } = server.address());
  console.log(`${app} is on http://localhost:${port}`);
  const all = others ? Object.values(networkInterfaces()).flat().filter((one) => one.family === "IPv4" && !one.internal) : [];
  all.forEach((one) => console.log(`For others: http://${one.address}:${port}`));
  if (helped) console.log(`For agents: claude mcp add --transport http ${name} http://localhost:${port}/mcp`);
});
listen();
