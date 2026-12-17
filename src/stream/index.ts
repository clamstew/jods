export { stream } from "./core";
export { streamFromBroadcastChannel, fromLineStream } from "./utils";
export {
  applyStreamPatch,
  isJsonPatchOperation, // exported for advanced/lower-level use
} from "./patch";
export { attachSource } from "./source";
export type {
  StreamOptions,
  StreamSource,
  StreamPatch,
  StreamSchema,
  SchemaLike,
  StreamTeardown,
  StreamFunctionSource,
  JSONPatchOperation,
} from "./types";
