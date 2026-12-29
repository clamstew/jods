import { WebSocketServer } from "ws";
import { store } from "jods";
import { sync } from "jods/live";
import { file, serve } from "jods/live/server";

const board = store({ tasks: [] });
sync(file("board.jsonl"), board);

new WebSocketServer({ port: 3000 }).on("connection", (socket) =>
  serve(socket, board, {
    canWrite: (path, value) => !/\bcat\b/i.test(JSON.stringify(value)),
  })
);
