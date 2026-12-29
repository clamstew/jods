/**
 * Test setup file for jods
 * This file is imported by Jest to set up the test environment
 */

import "@testing-library/jest-dom";
import { setupTestUtils } from "./testUtils";

// Initialize test utilities
setupTestUtils();

// jsdom has no CustomElementRegistry.getName; record define() so ancestor() can name tags.
const registry = globalThis.customElements as CustomElementRegistry & {
  getName?: (ctor: CustomElementConstructor) => string | null;
};
if (registry && typeof registry.getName !== "function") {
  const names = new WeakMap<CustomElementConstructor, string>();
  const define = registry.define.bind(registry);
  registry.define = (name, ctor, options) => {
    names.set(ctor, name);
    return define(name, ctor, options);
  };
  registry.getName = (ctor) => names.get(ctor) ?? null;
}
