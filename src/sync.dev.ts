/** `jods/sync` in development. See `src/index.dev.ts`: hints only, the module itself is the published one. */
import { sync as sync0 } from "./sync";
import { hint } from "./dev/hint";
import { uses } from "./dev/two-ways";

export * from "./sync";

const first = (path: unknown): string => String(path).split(".")[0];

export const sync = ((socket: any, store: any, options: any = {}) => {
  const stop = sync0(socket, store, options);
  if (!socket.send && typeof socket.postMessage === "function" && !options.receiveOnly)
    hint(
      socket.constructor?.name === "BroadcastChannel"
        ? `sync() sends nothing through a BroadcastChannel, because it has no send(). Write: import { syncWithBroadcastChannel } from "jods/sync"; syncWithBroadcastChannel(store, ${JSON.stringify(socket.name)}).`
        : "sync() sends nothing, because the first argument has no send(). Give it { send: (text) => port.postMessage(text), onmessage: null } and pass each message to its onmessage."
    );
  // Only for what looks like a WebSocket. A channel between tabs is as fast as the
  // storage and settles, and a worker belongs to one tab. With a custom filter, or
  // one direction only, we cannot tell.
  if (
    typeof socket.readyState !== "number" ||
    options.receiveOnly || options.filter || options.mapToPatch || options.mapFromPatch
  )
    return stop;
  const allowed = [...(options.allowKeys || []), ...(options.allowPaths || [])].map(first);
  const done = uses(store, "sync", {
    covers: (key) =>
      (!allowed.length || allowed.includes(key) || allowed.includes("*")) &&
      !options.sensitiveKeys?.includes(key),
  });
  return () => {
    done();
    stop();
  };
}) as typeof sync0;
