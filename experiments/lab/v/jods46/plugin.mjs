// The published 4.6.0: NPM_JODS=<unpacked package>/dist
import { join } from "node:path";
const file = (p) => (p === "jods" ? "index.js" : p.slice(5).replace("persist/", "persist-") + ".js");
export default { name: "npm", setup(b) { b.onResolve({ filter: /^jods(\/.*)?$/ }, (a) => ({ path: join(process.env.NPM_JODS, file(a.path)) })); } };
