import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { WebSocketServer } from "ws";
import { json, store } from "jods";
import { persist, serve } from "jods/live/server";

const [port = "3000", file = "plan.jsonl"] = process.argv.slice(2);
const plan = store({ boards: [], members: [] });
persist(plan, file); // before the first page connects

const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
const http = createServer((request, response) => {
  const path = new URL(request.url, "http://x").pathname;
  if (path === "/plan.json") return response.end(JSON.stringify(json(plan))); // for the test
  try {
    const name = path === "/" ? "/index.html" : path;
    const body = readFileSync(new URL(`./public${name}`, import.meta.url));
    response.writeHead(200, { "content-type": types[extname(name)], "cache-control": "no-store" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(+port, () => console.log("ready"));

new WebSocketServer({ server: http, path: "/live" }).on("connection", socket =>
  serve(plan, socket, { canWrite: path => path[0] === "boards" || path[0] === "members" })
);
