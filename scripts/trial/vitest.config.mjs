// The normal configuration, plus a list of all tests with the line where each begins: RESULTS=results.json npx vitest run --config scripts/trial/vitest.config.mjs
import { writeFileSync } from "node:fs";
import { defineConfig, mergeConfig } from "vitest/config";
import base from "../../vite.config.ts";
const list = { onFinished(files = []) {
  const all = [], look = (t, file) => { if (t.type === "test") all.push({ file, line: t.location?.line, name: t.name, state: t.result?.state ?? t.mode, message: t.result?.errors?.[0]?.message?.split("\n")[0] }); t.tasks?.forEach((x) => look(x, file)); };
  for (const f of files) { const file = f.filepath.split("src/__tests__/")[1] ?? f.filepath; if (!f.tasks.length && f.result?.errors?.length) all.push({ file, state: "does not load", message: f.result.errors[0].message.split("\n")[0] }); look(f, file); }
  if (process.env.RESULTS) writeFileSync(process.env.RESULTS, JSON.stringify(all, null, 1));
  const n = (state) => all.filter((t) => t.state === state).length; console.log(`${all.length} tests: ${n("pass")} pass, ${n("fail")} fail, ${n("skip")} skipped, ${n("does not load")} files do not load`);
} };
export default defineConfig(async (env) => mergeConfig(typeof base === "function" ? await base(env) : base, { root: process.cwd(), test: { includeTaskLocation: true, reporters: [list] } }));
