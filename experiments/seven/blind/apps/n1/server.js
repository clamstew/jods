import { join } from "node:path";
import express from "express";
import { store } from "jods";
import { persist, serve } from "jods/live/server";
import { WebSocketServer } from "ws";

const list = store({ todos: [] });
persist(list, join(process.env.DATA, "list.jsonl")); // before the first page connects

const server = express()
  .use(express.static(join(import.meta.dirname, "public")))
  .listen(process.env.PORT);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => serve(list, socket));
