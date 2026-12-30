import express from "express";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, join(process.env.DATA ?? ".", "list.jsonl")); // before the first page connects

const app = express().use(express.static(join(import.meta.dirname, "public")));
const server = app.listen(process.env.PORT ?? 3000);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => {
  socket.on("error", console.error); // a broken connection must not end the server
  serve(list, socket);
});
