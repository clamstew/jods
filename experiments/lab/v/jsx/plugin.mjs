// esbuild's own JSX transform (automatic runtime); `lib` is the runtime.
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
export const jsx = (here) => ({ name: "jsx", setup(b) {
  // The repo tsconfig wins over the esbuild options, a comment in the file wins over both.
  b.onResolve({ filter: /^lib\/jsx-runtime$/ }, () => ({ path: join(here, "lib.js") }));
  b.onLoad({ filter: /v\/[\w-]+\/(table|board)\.js$/ }, ({ path }) => ({ contents: "/** @jsxRuntime automatic @jsxImportSource lib */" + readFileSync(path, "utf8"), loader: "jsx" }));
} });
export default jsx(dirname(new URL(import.meta.url).pathname));
