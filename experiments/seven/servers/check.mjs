// The 20 checks of ../blind/check.mjs, and killed.mjs, with each server here. Takes about a minute for each
//   MODULES=<folder with node_modules of ../blind/apps/j1> BUN=<path> DENO=<path> WORKERD=<path> node check.mjs [name ...]
// Get them with `npm i bun`, `npm i deno` and `npm i workerd`, each in a folder of its own. Without a path that one is left out
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const here = import.meta.dirname, app = join(here, "../blind/apps/j1"), { MODULES, BUN, DENO, WORKERD } = process.env, chosen = process.argv.slice(2);
if (!MODULES) throw Error("MODULES=<folder with node_modules: npm install in ../blind/apps/j1>");
const env = { ...process.env, NO_PROXY: "localhost", no_proxy: "localhost" }, wait = (ms) => new Promise((done) => setTimeout(done, ms)), esbuild = join(MODULES, "node_modules/.bin/esbuild");
const all = {
  node: [process.execPath, "server.js", join(app, "server.js")],
  "node's server in bun": [BUN, "server.js", join(app, "server.js")],
  "node's server in deno": [DENO, "run -A server.js", join(app, "server.js")],
  bun: [BUN, "server.js", join(here, "bun.js")],
  deno: [DENO, "run -A server.js", join(here, "deno.js")],
  cloudflare: [WORKERD && "bash", "run.sh", join(here, "cloudflare/worker.js")],
};
let wrong = 0;
for (const [name, [run, start, server]] of Object.entries(all)) {
  if (chosen.length ? !chosen.includes(name) : !run) continue;
  const folder = mkdtempSync(join(tmpdir(), "jods-servers-"));
  for (const part of ["package.json", "public", "src"]) cpSync(join(app, part), join(folder, part), { recursive: true });
  symlinkSync(join(MODULES, "node_modules"), join(folder, "node_modules"));
  execFileSync(esbuild, ["src/page.js", "--bundle", "--format=esm", "--minify", "--outfile=public/page.js"], { cwd: folder, stdio: "ignore" });
  cpSync(server, join(folder, "server.js"));
  if (name === "cloudflare") {
    for (const part of ["assets.js", "config.capnp"]) cpSync(join(here, "cloudflare", part), join(folder, part));
    execFileSync(esbuild, ["server.js", "--bundle", "--format=esm", "--external:node:*", "--outfile=bundle.js"], { cwd: folder, stdio: "ignore" });
    writeFileSync(join(folder, "run.sh"), `exec ${WORKERD} serve config.capnp --experimental --directory-path data=$DATA --socket-addr http=localhost:$PORT\n`);
    chmodSync(join(folder, "run.sh"), 0o755);
  }
  const said = await new Promise((done) => {
    let text = "";
    const child = spawn(process.execPath, [join(here, "../blind/check.mjs"), folder], { env: { ...env, RUN: run, START: start } });
    for (const s of [child.stdout, child.stderr]) s.on("data", (d) => (text += d));
    child.on("exit", () => done(text.trim().split("\n")));
  });
  const right = said.at(-1).startsWith("20 of 20");
  console.log(`${right ? "ok   " : "WRONG"} ${name}: ${said.at(-1)}`, ...(right ? [] : ["\n" + said.filter((line) => !line.startsWith("ok")).join("\n")]));
  const data = join(folder, "data"), port = 4000 + Math.floor(Math.random() * 1000);
  mkdirSync(data);
  const child = spawn(run, start.split(" "), { cwd: folder, env: { ...env, PORT: port, DATA: data }, stdio: "ignore" });
  while (!(await fetch(`http://localhost:${port}/`).catch(() => 0))) await wait(100);
  let killed;
  try {
    killed = String(execFileSync(process.execPath, [join(here, "killed.mjs"), port], { env })).trim();
  } catch (e) {
    killed = String(e.stdout || e).trim();
  }
  console.log(`${killed.startsWith("all right") ? "ok   " : "WRONG"} ${name}: pages that are killed: ${killed}`);
  child.kill("SIGKILL");
  await wait(200);
  rmSync(folder, { recursive: true, force: true });
  wrong += !right + !killed.startsWith("all right");
}
process.exit(wrong ? 1 : 0);
