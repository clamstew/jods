import { Store, StoreState } from "../core/store";
import { flush as tell, NODE } from "../core/store/engine";
import { diffSnapshots } from "../diff/walk";
import { collect, patch, write, Changes } from "./patch";
import { copy, isObject, syncSnapshot, toWire } from "./computed";
import { debug } from "../utils/debug";
import { onUpdate } from "../life-cycle/on-update";
import {
  SyncMessage,
  SyncSocket,
  SyncConnectionStatus,
  SyncOptions,
} from "./types";

/**
 * A BroadcastChannel. Written out, because a server project may not have the
 * types of the browser, and `sync()` would then take anything.
 */
interface SyncTabs
  extends Pick<SyncSocket, "addEventListener" | "removeEventListener"> {
  name: string; // a Worker and a MessagePort have none: they need an adapter
  postMessage: (msg: any) => void;
  self?: undefined; // not a window
}

/** Sends that wait until a remote change is applied completely. */
let waiting: Set<() => void> | undefined;

/**
 * Bidirectional syncing of store state with a socket-like channel.
 * Detects local changes and sends them to the remote, while
 * also applying incoming changes from the remote to the local store.
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { sync } from "jods/sync";
 *
 * const s = store({ count: 0, user: { name: "John" } });
 * const socket = new WebSocket("wss://example.com");
 * const unsubscribe = sync(socket, s);
 * // later: unsubscribe();
 * ```
 *
 * @param socket - Socket-like object with send() and onmessage, or a BroadcastChannel
 * @param store - JODS store to sync
 * @param options - Configuration options
 * @returns Cleanup function that stops syncing and removes listeners
 */
export function sync<T extends StoreState>(
  socket: SyncSocket | SyncTabs,
  store: Store<T>,
  options?: SyncOptions<T>,
): () => void;
export function sync<T extends StoreState>(
  socket: SyncSocket | SyncTabs,
  store: T & Partial<Store<T>>,
  options?: SyncOptions<T>,
): () => void;
export function sync<T extends StoreState>(
  link: SyncSocket | SyncTabs,
  store: T & Partial<Store<T>>,
  options: SyncOptions<T> = {},
): () => void {
  const socket = link as SyncSocket & Partial<SyncTabs>;
  // In every build: swapped arguments would sync nothing, silently.
  if (!socket?.addEventListener && !("onmessage" in Object(socket)))
    throw TypeError("(socket, store)");
  // Private data must not be sent because the filter was forgotten
  const old = ["sensitiveKeys", "allowKeys", "allowPaths"].find((name) => (options as any)[name]);
  if (old)
    throw TypeError(`Use { protect: protect({ ${old} }) }, with protect from "jods/sync/protect"`);
  // Basic setup
  const clientId = Math.random().toString(36).substring(2);
  let lastSnapshot = syncSnapshot(store as T);
  let queued = false;
  let applying = false; // applying: remote patch in progress
  let batchTimeout: ReturnType<typeof setTimeout> | undefined;
  let connectionStatus = SyncConnectionStatus.DISCONNECTED;
  let reconnectAttempts = 0;
  let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;

  // Configuration values
  const throttleMs = options.throttleMs ?? options.throttle ?? 100;
  const maxMessageSize = options.maxMessageSize ?? 1048576; // 1MB default
  const batchTimeWindow = options.batchTimeWindow ?? 300;
  const autoReconnect = options.autoReconnect ?? true;
  const maxReconnectAttempts = options.maxReconnectAttempts ?? 5;
  const reconnectDelay = options.reconnectDelay ?? 1000;
  const prefix = options.prefix || "jods-sync";
  const filterPaths = options.protect;

  // Initialize
  let isActive = true;

  const reportError = (err: unknown) => {
    const error = err instanceof Error ? err : new Error(String(err));
    debug.error("sync", `Sync error: ${error.message}`);
    options.onError?.(error);
  };

  // Update and notify about connection status changes
  const setConnectionStatus = (status: SyncConnectionStatus) => {
    if (connectionStatus === status) return;

    connectionStatus = status;
    debug.log("sync", `Connection status changed to: ${status}`);

    try {
      options.onConnectionStatusChange?.(status);
    } catch (err) {
      debug.error("sync", `Error in onConnectionStatusChange callback: ${err}`);
    }
  };

  // Check if socket is likely open
  // WebSocket's CONNECTING, CLOSING and CLOSED. Others report nothing, or text
  // like RTCDataChannel's "open".
  const isSocketOpen = () => [1, "open", undefined].includes(socket.readyState);

  // Attempt reconnection with exponential backoff
  const attemptReconnect = () => {
    if (
      !autoReconnect ||
      !isActive ||
      reconnectAttempts >= maxReconnectAttempts
    ) {
      setConnectionStatus(SyncConnectionStatus.DISCONNECTED);
      return;
    }

    setConnectionStatus(SyncConnectionStatus.CONNECTING);
    const delay = reconnectDelay * 2 ** reconnectAttempts;
    reconnectAttempts++;

    debug.log(
      "sync",
      `Attempting reconnection ${reconnectAttempts}/${maxReconnectAttempts} in ${delay}ms`,
    );

    clearTimeout(reconnectTimeout);
    reconnectTimeout = setTimeout(() => {
      // For WebSocket-like objects, try reconnecting
      if (
        ![1, "open"].includes(socket.readyState as any) &&
        typeof (socket as any).reconnect === "function"
      ) {
        try {
          (socket as any).reconnect();
        } catch (err) {
          debug.error("sync", `Error reconnecting: ${err}`);
          attemptReconnect();
        }
      } else if (isSocketOpen()) {
        // Socket is already open or has auto-reconnected
        resume();
      } else {
        // Can't reconnect
        attemptReconnect();
      }
    }, delay);
  };

  // Handle incoming messages
  const handleMessage = (event: any) => {
    if (!isActive) return;

    const receive = () => {
      const rawData = event.data;
      if (!rawData) {
        debug.warn("sync", "Received empty message, ignoring");
        return;
      }

      // Parse the message
      let data;
      try {
        data = JSON.parse(rawData);
      } catch (err) {
        debug.error("sync", `Error parsing message: ${err}`);
        return;
      }

      // Reset reconnect attempts on successful message
      reconnectAttempts = 0;
      setConnectionStatus(SyncConnectionStatus.CONNECTED);

      // Ignore if no data or not a sync message
      if (!isObject(data?.changes)) {
        debug.log("sync", "Received non-sync message, ignoring");
        return;
      }

      // Check prefix
      if (data.prefix && data.prefix !== prefix) {
        debug.log(
          "sync",
          `Ignoring message with different prefix: ${data.prefix} (expected ${prefix})`,
        );
        return;
      }

      // Ignore own messages via clientId
      if (data.clientId === clientId) {
        debug.log("sync", "Ignoring own message");
        return;
      }

      // Every step below fails closed: a throw rejects the whole message and
      // is reported through onError at the end.
      // Paths name local keys, so they are checked after mapFromPatch.
      tell(); // a local write of this turn is heard of now, and not while `applying`
      const local = syncSnapshot(store as T);
      let finalChanges = applySecurityFiltering(
        options.mapFromPatch
          ? options.mapFromPatch(data.changes)
          : data.changes,
        local,
        true
      );
      if (!finalChanges) {
        debug.log("sync", `No changes left after security filtering, ignoring`);
        return;
      }

      validateChanges(finalChanges, local);
      if (options.sanitize) finalChanges = options.sanitize(finalChanges);

      // Returning null blocks the patch, a message replaces it, and nothing
      // keeps it as received.
      if (options.onPatchReceive) {
        const message = {
          clientId: data.clientId,
          changes: finalChanges,
          prefix: data.prefix,
          timestamp: data.timestamp,
        };
        const result = options.onPatchReceive(message);
        if (result === null) {
          debug.log("sync", "onPatchReceive rejected the patch");
          return;
        }
        finalChanges = (result as any)?.changes ?? message.changes;
      }

      // Callbacks may have added blocked paths back
      if (filterPaths)
        finalChanges = filterPaths(finalChanges as Changes<T>, local, true);
      if (!finalChanges) return;

      // Apply changes to store
      debug.log(
        "sync",
        `Applying remote changes: ${JSON.stringify(finalChanges).substring(
          0,
          100,
        )}`,
      );

      // With a local write still waiting to be sent, the new state is not what
      // the other side has. Patch copies: the store keeps the originals.
      const base =
        lastSnapshot !== local &&
        !options.receiveOnly &&
        patch(copy(lastSnapshot), copy(finalChanges, store));
      // Suppress echo sends while the remote patch mutates the store.
      applying = true;
      const outer = waiting;
      const sends = (waiting = new Set<() => void>());
      write(() => patch(store, finalChanges!));
      tell(); // who hears of it writes now, and not when `applying` is over
      applying = false;
      waiting = outer;
      // Also when a subscriber throws: the changes are in the store by then
      write(() => (lastSnapshot = base || syncSnapshot(store as T)));
      // One connection that throws must not keep the change from the others
      sends.forEach(write);
    };
    collect(() => write(receive)).forEach(reportError);
  };

  // Apply allowKeys / allowPaths / sensitiveKeys, then the custom filter.
  // Undefined when nothing is left.
  const applySecurityFiltering = (
    changes: Changes<T>,
    local: T,
    incoming: boolean
  ): Changes<T> | undefined => {
    const allowed = filterPaths
      ? filterPaths(changes, local, incoming)
      : changes;
    return allowed &&
      (!options.filter || options.filter(allowed)) &&
      Object.keys(allowed).length
      ? allowed
      : undefined;
  };

  // Throws when validateSchema rejects incoming changes
  const validateChanges = (changes: Changes<T>, local: T) => {
    const schema = options.validateSchema;
    if (!schema) return;
    if (typeof schema !== "function") {
      // A schema describes state, not diffs: check the state this would produce.
      schema.parse(patch(JSON.parse(JSON.stringify(local)), changes));
      return;
    }
    const result = schema(changes) as any;
    if ((result?.valid ?? result) !== true)
      throw new Error(
        result?.message || "Incoming changes failed validateSchema",
      );
  };

  // Throttled send of patch
  const sendDiff = (flush?: boolean) => {
    if (applying) return;
    if (!isActive || options.receiveOnly) {
      debug.log("sync", "Not sending diff: inactive or receiveOnly mode");
      return;
    }

    if (!isSocketOpen()) {
      debug.warn("sync", `Cannot send diff: socket is not open`);
      return;
    }

    const next = syncSnapshot(store as T);
    const rawChanges = toWire(diffSnapshots(lastSnapshot, next) || {}, next);

    if (!rawChanges) {
      debug.log("sync", `No changes detected, skipping diff send`);
      lastSnapshot = next;
      return;
    }

    if (options.batchUpdates && !flush) {
      // Wait, then send everything that changed as one diff
      batchTimeout ??= setTimeout(() => {
        batchTimeout = undefined;
        sendDiff(true);
      }, batchTimeWindow);
      return;
    }

    // Apply security filtering
    let changes = applySecurityFiltering(
      rawChanges as Changes<T>,
      next,
      false
    );

    // Only proceed if we have changes to send after filtering
    if (!changes) {
      debug.log(
        "sync",
        `No changes left after security filtering, skipping diff send`,
      );
      // Blocked changes must not be judged again with the next write
      lastSnapshot = next;
      return;
    }

    // A failed transform must not send the untransformed data
    if (options.mapToPatch) {
      try {
        changes = options.mapToPatch(changes);
      } catch (e) {
        reportError(e);
        return;
      }
    }

    // Some sockets deliver a reply before send() returns, and it moves the
    // baseline on, so set it first
    const before = lastSnapshot;
    lastSnapshot = next;

    const message: SyncMessage<T> = {
      clientId,
      changes,
      prefix,
      timestamp: Date.now(),
    };

    if (options.onDiffSend) {
      try {
        options.onDiffSend(message);
      } catch (e) {
        debug.error("sync", `Error in onDiffSend callback: ${e}`);
      }
    }

    let sending = false;
    try {
      const payload = JSON.stringify(message);
      const size = payload.length * 2; // Rough estimate, chars can be 1-4 bytes
      if (size > maxMessageSize)
        throw new Error(
          `Message size (${size} bytes) exceeds maximum allowed size (${maxMessageSize} bytes)`,
        );
      sending = true;
      if (!socket.send && socket.postMessage) socket.postMessage(payload);
      else socket.send(payload);
      reconnectAttempts = 0;
      debug.log("sync", `Sent changes: ${payload.substring(0, 100)}`);
    } catch (err) {
      // Try again later. A message that is too large would only grow
      if (sending) lastSnapshot = before;
      if (/closed/i.test(String(err))) handlers.close();
      reportError(err);
    }
  };

  // Throttle function to limit the rate of updates
  const schedule = () => {
    if (queued || applying) return;

    if (waiting) {
      // Another sync() is applying a change: pass it on whole, not key by key
      waiting.add(schedule);
    } else if (throttleMs <= 0) {
      // Send immediately if throttle is disabled
      sendDiff();
    } else {
      // Otherwise throttle
      queued = true;
      setTimeout(() => {
        queued = false;
        sendDiff();
      }, throttleMs);
    }
  };

  const resume = () => {
    setConnectionStatus(SyncConnectionStatus.CONNECTED);
    // Writes made while the socket was closed
    sendDiff(true);
  };

  const handlers = {
    message: handleMessage,
    open: () => {
      clearTimeout(reconnectTimeout);
      reconnectTimeout = undefined;
      reconnectAttempts = 0;
      resume();
    },
    close: () => {
      setConnectionStatus(SyncConnectionStatus.DISCONNECTED);
      attemptReconnect();
    },
    error: (err: any) => {
      setConnectionStatus(SyncConnectionStatus.ERROR);
      if (err) reportError(err);
      attemptReconnect();
    },
  };
  const eachHandler = (fn: (type: keyof typeof handlers) => void) =>
    (Object.keys(handlers) as Array<keyof typeof handlers>).forEach(fn);

  // Set up socket listeners
  eachHandler((type) => {
    if (socket.addEventListener) socket.addEventListener(type, handlers[type]);
    else if ("on" + type in socket)
      (socket as any)["on" + type] = handlers[type];
  });

  // Send local changes, unless in receiveOnly mode
  const unobserve = options.receiveOnly ? () => {} : onUpdate(store, schedule);

  // Initial connection status check
  if (isSocketOpen()) setConnectionStatus(SyncConnectionStatus.CONNECTED);
  else attemptReconnect();

  // Ref-count on the store node so persist/local can skip storage takes (#430).
  // `|| {}`: fake stores in tests have no NODE; a throwaway object is enough.
  const node: any = (store as any)[NODE] || {};
  node.y = -~node.y;

  // Return cleanup function
  return () => {
    if (!isActive) return;
    isActive = false;

    // Clearing a timer that was never set does nothing
    clearTimeout(reconnectTimeout);
    clearTimeout(batchTimeout);

    unobserve();

    eachHandler((type) => {
      if (socket.removeEventListener)
        socket.removeEventListener(type, handlers[type]);
      else if ("on" + type in socket) (socket as any)["on" + type] = null;
    });

    --node.y; // 0 is falsy: persist/local takes again

    debug.log("sync", "Sync stopped and cleaned up");
  };
}
