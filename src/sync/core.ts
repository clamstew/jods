import { Store, StoreState } from "../core/store";
import { json } from "../json";
import { diffSnapshots } from "../diff/walk";
import { patch, Changes } from "./patch";
import { createPathFilter } from "./protect";
import { copy, syncSnapshot } from "./computed";
import { debug } from "../utils/debug";
import { onUpdate } from "../life-cycle/on-update";
import {
  SyncMessage,
  SyncSocket,
  SyncConnectionStatus,
  SyncOptions,
} from "./types";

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
 * @param socket - Socket-like object with send() and onmessage
 * @param store - JODS store to sync
 * @param options - Configuration options
 * @returns Cleanup function that stops syncing and removes listeners
 */
export function sync<T extends StoreState>(
  socket: SyncSocket,
  store: Store<T>,
  options?: SyncOptions<T>,
): () => void;
export function sync<T extends StoreState>(
  socket: SyncSocket,
  store: T & Partial<Store<T>>,
  options?: SyncOptions<T>,
): () => void;
export function sync<T extends StoreState>(
  socket: SyncSocket,
  store: T & Partial<Store<T>>,
  options: SyncOptions<T> = {},
): () => void {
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
  const throttleMs = options.throttle ?? 100;
  const maxMessageSize = options.maxMessageSize ?? 1048576; // 1MB default
  const batchUpdates = options.batchUpdates ?? false;
  const batchTimeWindow = options.batchTimeWindow ?? 300;
  const autoReconnect = options.autoReconnect ?? true;
  const maxReconnectAttempts = options.maxReconnectAttempts ?? 5;
  const reconnectDelay = options.reconnectDelay ?? 1000;
  const prefix = options.prefix || "jods-sync";
  const filterPaths = createPathFilter(options);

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
  const isSocketOpen = (): boolean => {
    // WebSocket.OPEN is 1. Without readyState, assume it's open.
    const state = (socket as any).readyState;
    return typeof state !== "number" || state === 1;
  };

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
      if (!isActive) return;

      // For WebSocket-like objects, try reconnecting
      if (typeof (socket as any).reconnect === "function") {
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

    try {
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
      if (!data?.changes || typeof data.changes !== "object") {
        debug.log("sync", "Received non-sync message, ignoring");
        return;
      }

      // Check prefix
      if (prefix && data.prefix && data.prefix !== prefix) {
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

      // Validate incoming changes
      const changes = data.changes as Changes<T>;

      // Every step below fails closed: a throw rejects the whole message and
      // is reported through onError by the outer catch.
      // Paths name local keys, so they are checked after mapFromPatch.
      const local = syncSnapshot(store as T);
      let finalChanges = applySecurityFiltering(
        options.mapFromPatch ? options.mapFromPatch(changes) : changes,
        local,
        true
      );
      if (!finalChanges || Object.keys(finalChanges).length === 0) {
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
      try {
        // Check if the store has a patchState method which knows how to handle our change format
        if (typeof (store as any).patchState === "function") {
          (store as any).patchState(finalChanges);
        } else {
          // Otherwise use the standard patch function
          patch(store, finalChanges);
        }

        lastSnapshot = base || syncSnapshot(store as T);
      } finally {
        applying = false;
      }
    } catch (err) {
      reportError(err);
    }
  };

  // Apply allowKeys / allowPaths / sensitiveKeys, then the custom filter.
  const applySecurityFiltering = (
    changes: Changes<T>,
    local: T,
    incoming: boolean
  ): Changes<T> | undefined => {
    const allowed = filterPaths
      ? filterPaths(changes, local, incoming)
      : changes;
    return allowed && (!options.filter || options.filter(allowed))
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

  // Build and send one message. False when it should be tried again later.
  const sendChanges = (changes: Changes<T>): boolean => {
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
      socket.send(payload);
      reconnectAttempts = 0;
      debug.log("sync", `Sent changes: ${payload.substring(0, 100)}`);
    } catch (err) {
      if (/closed/i.test(String(err))) {
        setConnectionStatus(SyncConnectionStatus.DISCONNECTED);
        attemptReconnect();
      }
      reportError(err);
      // A message that is too large would only grow
      return !sending;
    }
    return true;
  };

  // Helper to consistently check whether we should send changes
  const shouldSendChanges = () => isActive && !options.receiveOnly;

  // Throttled send of patch
  const sendDiff = (flush?: boolean) => {
    if (applying) return;
    if (!shouldSendChanges()) {
      debug.log("sync", "Not sending diff: inactive or receiveOnly mode");
      return;
    }

    if (!isSocketOpen()) {
      debug.warn("sync", `Cannot send diff: socket is not open`);
      return;
    }

    const next = syncSnapshot(store as T);
    // Copy the change: filters and mapToPatch may edit it, snapshots are shared.
    const rawChanges = json(diffSnapshots(lastSnapshot, next) || {});

    if (!rawChanges || Object.keys(rawChanges).length === 0) {
      debug.log("sync", `No changes detected, skipping diff send`);
      lastSnapshot = next;
      return;
    }

    if (batchUpdates && !flush) {
      // Wait, then send everything that changed as one diff
      batchTimeout ??= setTimeout(() => {
        batchTimeout = undefined;
        sendDiff(true);
      }, batchTimeWindow);
      return;
    }

    // Apply security filtering
    const filteredChanges = applySecurityFiltering(
      rawChanges as Changes<T>,
      next,
      false
    );

    // Only proceed if we have changes to send after filtering
    if (!filteredChanges || Object.keys(filteredChanges).length === 0) {
      debug.log(
        "sync",
        `No changes left after security filtering, skipping diff send`,
      );
      // Blocked changes must not be judged again with the next write
      lastSnapshot = next;
      return;
    }

    let changes = filteredChanges;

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
    if (!sendChanges(changes)) lastSnapshot = before;
  };

  // Throttle function to limit the rate of updates
  const schedule = () => {
    if (queued || applying) return;

    if (throttleMs <= 0) {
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

  // Listen for local changes
  let unobserve: () => void;

  const resume = () => {
    setConnectionStatus(SyncConnectionStatus.CONNECTED);
    // Writes made while the socket was closed
    sendDiff(true);
  };

  const handlers = {
    message: handleMessage,
    open: () => {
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

  const setupSync = () => {
    // Set up socket listeners
    if (socket.addEventListener) {
      eachHandler((type) => socket.addEventListener!(type, handlers[type]));
    } else if ("onmessage" in socket) {
      eachHandler((type) => {
        if ("on" + type in socket)
          (socket as any)["on" + type] = handlers[type];
      });
    } else {
      debug.error("sync", "Socket must have addEventListener or onmessage");
      return () => {};
    }

    // Listen for store changes only if not in receiveOnly mode
    if (options.receiveOnly) {
      // No-op function for cleanup if receiveOnly
      unobserve = () => {};
      debug.log("sync", "In receiveOnly mode, not observing store changes");
    } else {
      // Normal case - observe store changes for sending
      unobserve = onUpdate(store, schedule);
    }

    // Initial connection status check
    if (isSocketOpen()) {
      setConnectionStatus(SyncConnectionStatus.CONNECTED);
    } else {
      attemptReconnect();
    }

    // Return cleanup function
    return () => {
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

      debug.log("sync", "Sync stopped and cleaned up");
    };
  };

  // Start sync and return cleanup function
  return setupSync();
}
