import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { rmSync } from "node:fs";
export const { chromium } = createRequire("/")("playwright");
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function server(port, file) {
  const child = spawn(process.execPath, ["-C", process.env.COND ?? "development", new URL("./app/server.mjs", import.meta.url).pathname, port, file], { stdio: ["ignore", "pipe", "pipe"] });
  child.log = "";
  child.stderr.on("data", d => (child.log += d));
  await new Promise((ok, no) => { child.stdout.on("data", d => { child.log += d; ok(); }); child.on("exit", c => no(Error("server ended " + c + child.log))); });
  child.log = "";
  return child;
}
export const fresh = file => rmSync(file, { force: true });
