import express from "express";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { store } from "jods";
import { sync } from "jods/live";
import { file, serve } from "jods/live/server";

const list = store({ todos: [] });
sync(file(join(process.env.DATA || ".", "list.jsonl")), list); // before the first page connects

const server = express()
  .use(express.static(join(import.meta.dirname, "public")))
  .listen(process.env.PORT || 5500);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => serve(socket, list));
