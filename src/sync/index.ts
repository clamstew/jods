/**
 * Bidirectional store sync over WebSocket / BroadcastChannel / custom sockets.
 *
 * Import from `jods/sync` so apps that never sync pay 0 bytes on the main
 * `jods` entry (same pattern as `jods/stream`).
 *
 * @packageDocumentation
 */
export * from "./types";
export * from "./core";
export * from "./utils";
export { patch, type Changes } from "./patch"; // closely related
