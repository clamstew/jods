import { join } from "node:path";
import express from "express";
import { store } from "jods";
import { sync } from "jods/live";
import { file, serve } from "jods/live/server";
import { WebSocketServer } from "ws";

const list = store({ todos: [] });
sync(file(join(process.env.DATA || ".", "list.jsonl")), list);

const app = express().use(express.static(join(import.meta.dirname, "public")));
const server = app.listen(process.env.PORT || 3000);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => serve(socket, list));
