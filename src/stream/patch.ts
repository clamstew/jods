import { Store, StoreState } from "../core/store";
import { patch as mergeChanges, Changes } from "../sync/patch";
import { debug } from "../utils/debug";
import { JSONPatchOperation, StreamPatch } from "./types";

/**
 * Decode a single JSON Pointer reference token per RFC 6901
 * (`~1` -> `/`, `~0` -> `~`).
 */
function decodeToken(token: string): string {
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

/**
 * Split a JSON Pointer path (e.g. `/messages/-`) into decoded tokens.
 * Returns an empty array for the root pointer (`""` or `"/"`).
 */
function parsePointer(path: string): string[] {
  if (path === "" || path === "/") return [];
  if (path[0] !== "/") {
    throw new Error(`Invalid JSON Pointer path: "${path}" (must start with /)`);
  }
  return path.slice(1).split("/").map(decodeToken);
}

/**
 * Type guard: is `value` a single JSON Patch operation?
 */
export function isJsonPatchOperation(value: any): value is JSONPatchOperation {
  return (
    !!value &&
    typeof value === "object" &&
    typeof value.op === "string" &&
    typeof value.path === "string"
  );
}

/**
 * Apply a single RFC 6902-style operation to `target` in place.
 *
 * Supports `add`, `replace`, and `remove`. The `-` array token appends.
 * Mutates the live store object so jods reactivity fires for the touched
 * paths.
 */
function applyOperation<T extends StoreState>(
  target: T,
  op: JSONPatchOperation
): void {
  const tokens = parsePointer(op.path);

  if (tokens.length === 0) {
    throw new Error(
      `Root-level "${op.op}" is not supported; target a child path instead`
    );
  }

  // Navigate to the parent container of the final token.
  let parent: any = target;
  for (let i = 0; i < tokens.length - 1; i++) {
    const token = tokens[i];
    if (parent == null || typeof parent !== "object") {
      throw new Error(
        `Cannot resolve path "${op.path}": "${token}" is not traversable`
      );
    }
    parent = parent[token];
  }

  if (parent == null || typeof parent !== "object") {
    throw new Error(
      `Cannot apply "${op.op}" at "${op.path}": parent is not an object`
    );
  }

  const key = tokens[tokens.length - 1];
  const parentIsArray = Array.isArray(parent);

  switch (op.op) {
    case "add": {
      if (parentIsArray) {
        if (key === "-") {
          parent.push(op.value);
        } else {
          const index = Number(key);
          if (!Number.isInteger(index) || index < 0) {
            throw new Error(`Invalid array index "${key}" in "${op.path}"`);
          }
          parent.splice(index, 0, op.value);
        }
      } else {
        parent[key] = op.value;
      }
      return;
    }
    case "replace": {
      if (parentIsArray && key !== "-") {
        const index = Number(key);
        if (!Number.isInteger(index) || index < 0) {
          throw new Error(`Invalid array index "${key}" in "${op.path}"`);
        }
        parent[index] = op.value;
      } else if (parentIsArray && key === "-") {
        parent.push(op.value);
      } else {
        parent[key] = op.value;
      }
      return;
    }
    case "remove": {
      if (parentIsArray) {
        const index = Number(key);
        if (!Number.isInteger(index) || index < 0) {
          throw new Error(`Invalid array index "${key}" in "${op.path}"`);
        }
        parent.splice(index, 1);
      } else {
        delete parent[key];
      }
      return;
    }
    default: {
      // Exhaustiveness guard for forward compatibility.
      throw new Error(`Unsupported JSON Patch op: "${(op as any).op}"`);
    }
  }
}

/**
 * Apply a {@link StreamPatch} to the store.
 *
 * - A single op or array of ops are applied as JSON Patch operations.
 * - Anything else is merged as a `Changes<T>` / `Partial<T>` object using
 *   the shared sync patch logic.
 *
 * Multiple operations are wrapped in `store.batch()` when the store exposes
 * it, so a burst of ops produces a single notification.
 */
export function applyStreamPatch<T extends StoreState>(
  store: T & Partial<Store<T>>,
  streamPatch: StreamPatch<T>
): void {
  const ops: JSONPatchOperation[] | null = Array.isArray(streamPatch)
    ? (streamPatch as JSONPatchOperation[])
    : isJsonPatchOperation(streamPatch)
      ? [streamPatch]
      : null;

  if (ops) {
    if (ops.length === 0) return;
    const run = () => {
      for (const op of ops) {
        if (!isJsonPatchOperation(op)) {
          throw new Error(
            `Invalid JSON Patch operation: ${JSON.stringify(op).slice(0, 80)}`
          );
        }
        applyOperation(store as T, op);
      }
    };
    if (ops.length > 1 && typeof store.batch === "function") {
      store.batch(run, "jods-stream");
    } else {
      run();
    }
    debug.log("stream", `Applied ${ops.length} patch op(s)`);
    return;
  }

  // Fallback: treat as a partial/Changes object and merge.
  if (typeof (store as any).patchState === "function") {
    (store as any).patchState(streamPatch as Changes<T>);
  } else {
    mergeChanges(store as T, streamPatch as Changes<T>);
  }
  debug.log("stream", "Merged partial changes into store");
}
