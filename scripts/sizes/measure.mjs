// Measures gzipped sizes. Every number comes from size-limit, the same tool as
// `pnpm size`, so there is one method for jods and for the other libraries:
// esbuild bundles and minifies what you import, then gzip. React, Preact and
// other peer dependencies are not counted.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import smallLib from "@size-limit/preset-small-lib";
import sizeLimit from "size-limit";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));

const PEERS = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "preact",
  "preact/hooks",
  "preact/jsx-runtime",
  "zod",
  "node:fs", // jods/live/server runs in Node
];

/** Entries that have no limit in .size-limit.json. */
const WITHOUT_LIMIT = ["jods/zod"];

/** What an app imports next to `store`. The first three come from `jods` too. */
const FEATURES = {
  computed: "{ computed }",
  json: "{ json }",
  onUpdate: "{ onUpdate }",
  "jods/diff": "{ diff }",
  "jods/react": "{ useJods }",
  "jods/preact": "{ useJods }",
  "jods/element": "{ JodsElement }",
  "jods/html": "{ html }",
  "jods/html/hydrate": "{ html }",
  "jods/h": "{ h }",
  "jods/list": "{ reconcileList }",
  "jods/persist/local": "{ persist }",
  "jods/persist/session": "{ persist }",
  "jods/persist/indexeddb": "{ persist }",
  "jods/persist": "{ persist }",
  "jods/persist/adapters": "{ createIndexedDBStorage }",
  "jods/history": "{ history }",
  "jods/live": "{ saved, sync }",
  "jods/live/server": "{ file, serve }",
  "jods/batch": "{ batch }",
  "jods/sync": "{ sync }",
  "jods/stream": "{ stream }",
  "jods/i18n": "{ i18n }",
  "jods/zod": "{ j }",
};

/** Whole apps: `store` and these entries, with the imports above. */
const SETS = [
  ["jods/element"],
  ["jods/element", "jods/h"],
  ["jods/element", "jods/html"],
  ["jods/element", "jods/html", "jods/live", "jods/history"],
  ["jods/react"],
  ["jods/react", "jods/persist", "jods/history"],
];

/**
 * What you import to make a store the usual way. For Redux Toolkit that is
 * `configureStore` with `createSlice`. `configureStore` alone makes a store too,
 * so it is measured as well.
 */
const OTHERS = {
  valtio: { from: "valtio/vanilla", import: "{ proxy }" },
  zustand: { from: "zustand/vanilla", import: "{ createStore }" },
  "@preact/signals-core": { from: "@preact/signals-core", import: "{ signal }" },
  // Installed in docs/, so that the published package.json does not change.
  "@reduxjs/toolkit": {
    from: "@reduxjs/toolkit",
    import: "{ configureStore, createSlice }",
    alone: "{ configureStore }",
    folder: "docs",
  },
};

const nameOf = (entries) => ["store", ...entries].join(" + ");

/** `jods/persist/local` -> the built file that the package gives for it. */
function builtFile(entry) {
  const found = readJson("package.json").exports[entry.replace("jods", ".")];
  const file = found.import ?? found; // a path, or one for each condition
  const path = join(root, file.default ?? file);
  if (!existsSync(path)) throw new Error(`${path} is missing. Run \`pnpm build\` first.`);
  return path;
}

/** Sizes in bytes. Each check says what to import from which file or package. */
async function measure(checks) {
  const results = await sizeLimit(smallLib, {
    checks: checks.map(({ format, ...check }) => ({
      files: [],
      ignore: PEERS,
      gzip: true,
      modifyEsbuildConfig: (config) => ({
        ...config,
        absWorkingDir: root,
        nodePaths: [join(root, "node_modules"), join(root, "docs/node_modules")],
        logLevel: "error",
        ...(format && { format }),
      }),
      ...check,
    })),
  });
  return results.map((result) => result.size);
}

/** Each entry as a whole, as `pnpm size` measures it, with its limit. */
async function measureEntries() {
  const checks = readJson(".size-limit.json").filter((check) => !check.path.includes("*")); // not the whole page: SETS has it
  const files = Object.fromEntries(
    Object.keys(readJson("package.json").exports).map((key) => {
      const entry = key.replace(".", "jods");
      return [builtFile(entry), entry];
    })
  );
  const entries = {};
  const limits = {};
  const jobs = checks.map((check) => {
    const path = join(root, check.path);
    if (!files[path]) throw new Error(`.size-limit.json: ${check.path} is not an entry of the package.`);
    const name = check.import === "{ store }" ? "store" : files[path];
    limits[name] = check.limit;
    return { name, path, check };
  });
  for (const entry of WITHOUT_LIMIT) {
    if (limits[entry]) throw new Error(`${entry} has a limit now. Remove it from WITHOUT_LIMIT.`);
    jobs.push({ name: entry, path: builtFile(entry), check: { import: "*" } });
  }
  const missing = Object.values(files).filter((entry) => !jobs.some((job) => job.name === entry));
  if (missing.length) throw new Error(`Nothing measures ${missing.join(", ")}.`);

  const sizes = await measure(
    jobs.map(({ path, check }) => ({
      files: [path],
      ...(check.import && { import: { [path]: check.import } }),
      ...(check.ignore && { ignore: check.ignore }),
    }))
  );
  jobs.forEach(({ name }, i) => (entries[name] = sizes[i]));
  return { entries, limits };
}

/** Only `store`, for `pnpm bench:size`. */
export async function measureStore() {
  return (await measure([{ import: { [builtFile("jods")]: "{ store }" } }]))[0];
}

/** The other libraries. With `skipMissing`, leaves out one that is not installed. */
export async function measureOthers({ skipMissing = false } = {}) {
  const found = Object.entries(OTHERS).filter(([name, { folder = "." }]) => {
    if (existsSync(join(root, folder, "node_modules", name))) return true;
    if (skipMissing) return false;
    throw new Error(`${name} is not installed. Run \`pnpm install\` in ${folder === "." ? "the repository" : folder}.`);
  });
  const checks = found.flatMap(([, other]) => [other.import, other.alone].filter(Boolean).map(
    (names) => ({ import: { [other.from]: names } })
  ));
  const sizes = await measure(checks);
  return Object.fromEntries(
    found.map(([name, other]) => [
      name,
      {
        version: readJson(join(other.folder ?? ".", "node_modules", name, "package.json")).version,
        size: sizes.shift(),
        ...(other.alone && { alone: sizes.shift() }),
      },
    ])
  );
}

function app(features) {
  const main = ["store"];
  const others = {};
  for (const name of features) {
    if (name.startsWith("jods/")) others[builtFile(name)] = FEATURES[name];
    else main.push(name);
  }
  return {
    import: { [builtFile("jods")]: `{ ${main.join(", ")} }`, ...others },
    // Without this, esbuild adds a `require` helper for each app that uses React.
    format: "esm",
  };
}

/** What each feature adds to an app with `store`, and what some common apps weigh. */
async function measureApps(store) {
  const features = Object.keys(FEATURES);
  const [alone, ...rest] = await measure([[], ...features.map((name) => [name]), ...SETS].map(app));
  return {
    adds: Object.fromEntries(features.map((name, i) => [name, rest[i] - alone])),
    // The same `store` as `pnpm size` shows, which differs by a few bytes.
    apps: Object.fromEntries(
      SETS.map((set, i) => [nameOf(set), store + rest[features.length + i] - alone])
    ),
  };
}

export async function measureAll() {
  const { entries, limits } = await measureEntries();
  const store = entries.store;
  const { adds, apps } = await measureApps(store);
  return { limits, sizes: { store, adds, apps, entries, others: await measureOthers() } };
}
