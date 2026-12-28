// node scripts/trial/sync-server.mjs [port] [file]: a list that all pages share. Open http://localhost:8080 in two windows.
// Stop the server and start it again, or change something while it is away: everybody has everything again when it is back.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
const { WebSocketServer } = createRequire(createRequire(import.meta.url).resolve("jsdom"))("ws");
import { store, json } from "../../dist/index.js";
import { sync } from "../../dist/live.js";
const [, , port = 8080, log = "board.log"] = process.argv;

// The server: a store, a file, and a socket for each page
const board = store({ title: "Our board", tasks: [{ id: 1, text: "Open a second window", done: false }] });
const file = {
  send: (text) => (JSON.parse(text).hi ? writeFileSync : appendFileSync)(log, text + "\n"),
  addEventListener(type, hear) {
    if (type === "message" && existsSync(log)) for (const data of readFileSync(log, "utf8").split("\n")) if (data) hear({ data });
  },
  removeEventListener() {},
};
sync(file, board, { source: true });
const web = createServer(({ url }, answer) => {
  const js = /^\/dist\/([\w-]+\.js)$/.exec(url)?.[1];
  answer.setHeader("content-type", js ? "text/javascript" : "text/html").end(js ? readFileSync(new URL("../../dist/" + js, import.meta.url)) : page);
}).listen(+port, () => process.send?.("ready") ?? console.log(`http://localhost:${port}`));
new WebSocketServer({ server: web }).on("connection", (socket) => sync(socket, board));

// The page: a store, localStorage, and a socket that opens again
const page = `<!doctype html><meta charset="utf-8"><title>Board</title><the-board></the-board>
<script type="module">
  import { store } from "/dist/index.js";
  import { sync } from "/dist/live.js";
  import { saved } from "/dist/live-saved.js";
  import { JodsElement } from "/dist/element.js";
  import { html } from "/dist/html.js";

  const board = store({ title: "", tasks: [] });
  addEventListener("pagehide", sync(saved("board"), board));
  const connect = () => {
    const socket = new WebSocket("ws://" + location.host), stop = sync(socket, board);
    socket.onclose = () => (stop(), setTimeout(connect, 300));
  };
  connect();

  class TheBoard extends JodsElement {
    render() {
      const add = (e) => {
        e.preventDefault();
        board.tasks.push({ id: crypto.randomUUID(), text: e.target.text.value, done: false });
        e.target.reset();
      };
      const row = (task) => html\`<li key=\${task.id}>
        <input type="checkbox" .checked=\${task.done} @change=\${() => (task.done = !task.done)} />
        <input .value=\${task.text} @input=\${(e) => (task.text = e.target.value)} />
        <button @click=\${() => (board.tasks = board.tasks.filter((t) => t !== task))}>x</button>
      </li>\`;
      return html\`<h1>\${board.title}</h1><ul>\${(board.tasks || []).map(row)}</ul>
        <form @submit=\${add}><input name="text" placeholder="What?" /></form>\`;
    }
  }
  customElements.define("the-board", TheBoard);
  window.board = board; // for scripts/trial/sync-real.mjs
</script>`;

process.on("message", () => process.send(json(board)));
