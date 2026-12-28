/**
 * Test setup file for jods
 * This file is imported by Jest to set up the test environment
 */

import "@testing-library/jest-dom";
import { setupTestUtils } from "./testUtils";

// Initialize test utilities
setupTestUtils();

// Add any other global test setup here as needed
// CLOCK=sync: ask at once after each write, as before 7.0, so that the old tests can check everything but the moment.
if (process.env.CLOCK === "sync") {
  (globalThis as any).CLOCK = 1;
  const later = globalThis.queueMicrotask.bind(globalThis);
  globalThis.queueMicrotask = (f: any) => (f.name === "flush" ? ((globalThis as any).hold ? ((globalThis as any).held = f) : f()) : later(f));
}
