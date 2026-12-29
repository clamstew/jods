/** The server for `sync()` of `jods/live`. `serve(socket, board)` for each page that connects, and `sync(file("board.jsonl"), board)` keeps it. */
export { serve, type ServeOptions } from "./serve";
export { file } from "./file";
