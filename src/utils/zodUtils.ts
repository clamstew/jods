/**
 * Utility functions for dynamically loading Zod
 * Allows for Zod to be a peer dependency and prevents bundling issues
 *
 * @knipIgnore These utilities are part of the internal API surface and are kept
 * for backward compatibility and future extensibility. Even though some functions
 * are not currently imported elsewhere, they provide a standardized interface for
 * interacting with Zod that may be used by downstream projects.
 */

/**
 * Dynamically loads Zod
 * @returns The Zod module or throws an error if not available
 * @public
 */
export function getZod() {
  try {
    // eslint-disable-next-line
    return require("zod");
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (_error) {
    throw new Error("Zod is required but could not be loaded");
  }
}

/**
 * Gets Zod's z object
 * @returns The z object from Zod
 * @public
 *
 * Supports Zod 3 and Zod 4. Both expose a `z` export on the package root;
 * Zod 4 also re-exports many helpers on the module itself, but `j`/`jod`
 * always forward through `z` so the curated alias stays stable.
 */
export function getZ() {
  const zod = getZod();
  // Prefer the canonical `z` namespace (Zod 3 + Zod 4). Fall back to the
  // module itself only if a bundler flattens the export unexpectedly.
  if (zod?.z) {
    return zod.z;
  }
  return zod;
}
