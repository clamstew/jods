import { StoreState } from "../core/store";
import { Changes } from "./patch";

/**
 * Message format for sync communication
 */
export interface SyncMessage<T extends StoreState> {
  clientId: string;
  changes: Changes<T>;
  prefix?: string;
  timestamp?: number; // Optional timestamp for ordering/debugging
}

/**
 * Event object received from socket communication
 */
export interface SyncMessageEvent {
  data: string;
}

/**
 * Interface for socket-like objects that can be used with sync()
 */
export interface SyncSocket {
  send: (msg: string) => void;
  /** Used when there is no addEventListener(). `any`, so a WebSocket fits. */
  onmessage?: ((event: any) => void) | null;
  addEventListener?: (
    type: "message" | "open" | "close" | "error",
    fn: (event: any) => void
  ) => void;
  removeEventListener?: (
    type: "message" | "open" | "close" | "error",
    fn: (event: any) => void
  ) => void;
  readyState?: number | string; // WebSocket numbers, RTCDataChannel text
}

/**
 * Add connection status tracking
 */
export enum SyncConnectionStatus {
  DISCONNECTED = "disconnected",
  CONNECTING = "connecting",
  CONNECTED = "connected",
  ERROR = "error",
}

/**
 * Configuration options for the sync function
 */
export interface SyncOptions<T extends StoreState> {
  /**
   * Milliseconds to wait between sending updates. 0 sends each one at once.
   * @default 100
   */
  throttleMs?: number;

  /**
   * Prefix for message type, useful for multiplexing multiple stores on one socket
   */
  prefix?: string;

  /**
   * Filter function to selectively sync parts of the store
   */
  filter?: (patch: Changes<T>) => boolean;

  /**
   * Transform outgoing patches before sending
   */
  mapToPatch?: (event: Changes<T>) => Changes<T>;

  /**
   * Transform incoming patches before applying
   */
  mapFromPatch?: (patch: Changes<T>) => Changes<T>;

  /**
   * Error handler for sync operations
   */
  onError?: (err: Error) => void;

  /**
   * Called when a diff is sent to the remote
   */
  onDiffSend?: (message: SyncMessage<T>) => void;

  /**
   * Called when a patch is received from the remote, before it is applied.
   * Return a message to apply its changes instead, `null` to block the patch,
   * or nothing to apply it as received. Throwing also blocks it. An `async`
   * function cannot block: jods does not wait for its promise.
   */
  onPatchReceive?: (
    message: SyncMessage<T>
  ) => SyncMessage<T> | null | undefined | void;

  /**
   * Only receive updates, never send local changes
   */
  receiveOnly?: boolean;

  /** Keeps private data here: `protect({ sensitiveKeys: ["token"] })` from `jods/sync/protect` */
  protect?: Protect<T>;

  /**
   * Maximum size in bytes for outgoing messages, counted as 2 bytes per
   * character of the JSON text. No limit by default. Set it when your server
   * has one. A larger message is not sent, and `onError` is called. The other
   * side misses that change for good, so load the state again.
   */
  maxMessageSize?: number;

  /**
   * Validate incoming changes before they are applied. Invalid ones are
   * rejected and reported through `onError`.
   * - Function: gets the raw changes, which use `diff()` markers such as
   *   `{ __old, __new }`. Return true, false, or `{ valid, message }`.
   * - Schema with `parse()` (such as Zod): checks the state the changes would
   *   produce. The parsed output is not used.
   */
  validateSchema?:
    | ((changes: Changes<T>) => boolean | { valid: boolean; message?: string })
    | { parse: (state: any) => unknown };

  /**
   * Sanitize incoming data before applying to store
   * This is applied after validation and filtering. Throwing blocks the changes.
   */
  sanitize?: (changes: Changes<T>) => Changes<T>;

  /** @deprecated Use `throttleMs`, as in `jods/history`. */
  throttle?: number;

  /**
   * Batch multiple updates into a single message when changes occur rapidly
   * @default false
   */
  batchUpdates?: boolean;

  /**
   * Maximum time to batch updates before sending (in ms)
   * @default 300
   */
  batchTimeWindow?: number;

  /**
   * Automatically attempt to reconnect if the connection is lost
   * @default true
   */
  autoReconnect?: boolean;

  /**
   * Maximum number of reconnection attempts
   * @default 5
   */
  maxReconnectAttempts?: number;

  /**
   * Base delay between reconnection attempts (in ms) - uses exponential backoff
   * @default 1000
   */
  reconnectDelay?: number;

  /**
   * Called when connection status changes
   */
  onConnectionStatusChange?: (status: SyncConnectionStatus) => void;
}

/** What may be sent and received. */
export interface ProtectRules<T extends StoreState = StoreState> {
  /**
   * List of top-level keys that are allowed to be synced (for security)
   */
  allowKeys?: Array<keyof T>;

  /**
   * List of nested property paths that are allowed to be synced (e.g., 'user.settings.theme').
   * `*` matches any one key. A path below a key in `allowKeys` narrows that key.
   */
  allowPaths?: string[];

  /**
   * List of property paths that should never be synced (e.g., 'user.password').
   * Wins over `allowKeys` and `allowPaths`. `*` matches any one key. A name
   * without a dot is blocked at any depth.
   */
  sensitiveKeys?: string[];
}

/** Made by `protect()` of `jods/sync/protect` */
export type Protect<T extends StoreState> = (changes: Changes<T>, local: T, incoming: boolean) => Changes<T> | undefined;
