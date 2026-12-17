// Re-export core functionality only (history lives at jods/history)
export * from "./store";
export * from "./computed";
export * from "./diff";
export * from "./json";

// Add batch exports
export { isBatchActive } from "./batch";

// Export types
export type { Store, StoreState, StoreContextOptions } from "./store";
export type { ComputedValue } from "./computed";
export type { DiffResult } from "../types"; // Keep this one from root since we haven't moved types.ts yet
