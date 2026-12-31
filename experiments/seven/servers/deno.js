// deno run -A server.js
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, `${Deno.env.get("DATA") ?? "."}/list.jsonl`); // before the first page connects
const types = { html: "text/html", js: "text/javascript", css: "text/css" };

Deno.serve({ port: +(Deno.env.get("PORT") ?? 3000) }, async request => {
  const { pathname } = new URL(request.url);
  if (pathname === "/live") {
    const { socket, response } = Deno.upgradeWebSocket(request);
    serve(list, socket);
    return response;
  }
  const name = pathname === "/" ? "/index.html" : pathname;
  const file = await Deno.readFile("public" + name).catch(() => undefined);
  return new Response(file, { status: file ? 200 : 404, headers: { "content-type": types[name.split(".").at(-1)] ?? "application/octet-stream" } });
});
