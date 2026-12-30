import { store } from "jods";
import { persist, serve } from "jods/live/server";

// The same as in docs/docs/guides/save-and-share.md, "Where the server runs"
const inDatabase = sql => {
  sql.exec("CREATE TABLE IF NOT EXISTS lines (data TEXT)");
  let hear, lines = 0;
  return {
    postMessage(data) {
      if (data.slice(0, 20).includes('"all":1,')) sql.exec("DELETE FROM lines"), (lines = 0); // this one has everything
      sql.exec("INSERT INTO lines VALUES (?)", data);
      if (++lines > 5000) hear({ data: '{"hi":1}' }); // asks for everything in one line
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      sql.exec("SELECT data FROM lines ORDER BY rowid").toArray().forEach(fn);
    },
  };
};

export class List {
  constructor({ storage }) {
    this.list = store({ todos: [] });
    persist(this.list, inDatabase(storage.sql));
  }
  fetch() {
    const { 0: page, 1: socket } = new WebSocketPair();
    socket.accept();
    serve(this.list, socket);
    return new Response(null, { status: 101, webSocket: page });
  }
}

export default {
  fetch(request, { LIST, ASSETS }) {
    const { pathname } = new URL(request.url);
    return pathname === "/live" ? LIST.get(LIST.idFromName("list")).fetch(request) : ASSETS.fetch(request);
  },
};
