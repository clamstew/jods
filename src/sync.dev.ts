/** `jods/sync` in development. The rules are in `src/index.dev.ts`. */
import { sync as sync0 } from "./sync";
import { watchArrivals } from "./dev/two-ways";

export * from "./sync";

export const sync = ((socket: any, store: any, options: any) => {
  const start = () => sync0(socket, store, options);
  // Only a real WebSocket: a channel between tabs is as fast as the storage, so
  // nothing gets lost there. And only when a message says itself which keys change.
  if (
    typeof WebSocket !== "function" ||
    !(socket instanceof WebSocket) ||
    ["allowKeys", "allowPaths", "sensitiveKeys", "filter", "sanitize", "mapFromPatch", "onPatchReceive"].some(
      (name) => options?.[name]
    )
  )
    return start();
  return watchArrivals(
    socket,
    "message",
    store,
    "server",
    (e: MessageEvent) => Object.keys(Object(JSON.parse(e.data).changes)),
    start
  );
}) as typeof sync0;
