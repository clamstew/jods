/**
 * `j` and `jod` are Zod's `z`, under a name that fits jods.
 *
 * ```ts
 * import { j } from "jods/zod";
 *
 * const Todo = j.object({ id: j.string(), title: j.string().min(3) });
 * type Todo = j.infer<typeof Todo>;
 * ```
 */
export { z as j, z as jod } from "zod";
