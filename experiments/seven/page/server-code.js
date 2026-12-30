import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const board = store({ tasks: [] });
persist(board, "board.jsonl");

new WebSocketServer({ port: 3000 }).on("connection", (socket) =>
  serve(board, socket, {
    canWrite: (path, value) => !/\bcat\b/i.test(JSON.stringify(value)),
  })
);
