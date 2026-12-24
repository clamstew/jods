import { jsx } from "../jsx/plugin.mjs";
import { dirname } from "node:path";
export default jsx(dirname(new URL(import.meta.url).pathname));
