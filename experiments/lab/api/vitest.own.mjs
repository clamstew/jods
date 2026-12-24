import { fileURLToPath } from "node:url";
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export default { root: at("../../../"), test: { globals: true, environment: "jsdom", setupFiles: ["./src/test/setup.ts"], include: ["src/__tests__/html/**/*.test.ts"], poolOptions: { threads: { singleThread: true }, forks: { singleFork: true } }, testTimeout: 5000 },
  plugins: [{ name: "own", enforce: "pre", resolveId: (id, from) => (/\/html$/.test(id) && /__tests__/.test(from || "") ? at("./own-as-html.js") : undefined) }] };
