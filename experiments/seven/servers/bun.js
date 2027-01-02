// bun server.js
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, `${process.env.DATA ?? "."}/list.jsonl`); // before the first page connects

Bun.serve({
  port: process.env.PORT ?? 3000,
  fetch(request, server) {
    const { pathname } = new URL(request.url);
    if (pathname === "/live") return server.upgrade(request, { data: new EventTarget() }) ? undefined : new Response("Not a WebSocket", { status: 400 });
    return new Response(Bun.file("public" + (pathname === "/" ? "/index.html" : pathname)));
  },
  websocket: {
    closeOnBackpressureLimit: true, // for a page that has stopped and reads nothing. It comes again when it wakes up
    open(socket) {
      socket.data.send = text => socket.send(text);
      socket.data.close = () => socket.close();
      serve(list, socket.data);
    },
    message: (socket, data) => socket.data.dispatchEvent(new MessageEvent("message", { data })),
    close: socket => socket.data.dispatchEvent(new Event("close")),
  },
});
