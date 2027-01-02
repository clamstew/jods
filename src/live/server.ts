/** The server for `sync()` of `jods/live`: `persist(board, "board.jsonl")` keeps the store, and `serve(board, socket)` is for each page that connects. */
export { serve, type ServeOptions } from "./serve";
export { persist } from "./file";
