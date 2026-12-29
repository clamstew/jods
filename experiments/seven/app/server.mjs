// A board for a team. In this folder: `npm i ws`, in the root of the repository: `pnpm build`. Then `node server.mjs`, and http://localhost:3000
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { store } from "../../../dist/index.js";
import { sync } from "../../../dist/live.js";
import { file, serve } from "../../../dist/live-server.js";

const board = store({ tasks: [] });
sync(file("board.jsonl"), board);

const http = createServer(async ({ url }, response) => {
  const path = url.startsWith("/dist/") ? "../../.." + url : url === "/board.js" ? "board.js" : "index.html";
  response.setHeader("content-type", path.endsWith(".js") ? "text/javascript" : "text/html").end(await readFile(new URL(path, import.meta.url)));
});
new WebSocketServer({ server: http }).on("connection", (socket) => serve(socket, board));
http.listen(process.env.PORT || 3000);
