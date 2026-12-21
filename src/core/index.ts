// Re-export core functionality only (history lives at jods/history, batch at jods/batch)
export * from "./store";

// Tiny batch-status helper; the batch runtime lives on jods/batch
export { isBatchActive } from "./batch-hook";

// Export types
export type { Store, StoreState, StoreContextOptions, StoreData } from "./store";
