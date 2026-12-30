// A small client for the browsers that Playwright cannot drive: a normal WebKit on Linux, and Safari on a Mac.
// Linux: `apt install webkit2gtk-driver xvfb`. Mac: `safaridriver --enable` once. (Tried on Linux only: nobody had a Mac.)
import { spawn } from "node:child_process";
const wait = (ms) => new Promise((done) => setTimeout(done, ms)), mac = process.platform === "darwin";
const linux = { binary: "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser", args: ["--automation"] };

/** Opens the browser. It gives back the few things of a Playwright page that the checks here need */
export async function webdriver() {
  const screen = 100 + Math.floor(Math.random() * 900), port = 20000 + screen, started = [];
  const begin = (command, args) => started.push(spawn(command, args, { stdio: "ignore", env: { ...process.env, DISPLAY: ":" + screen, no_proxy: "*", http_proxy: "", https_proxy: "" } }));
  if (!mac) begin("Xvfb", [":" + screen, "-screen", "0", "1280x900x24"]), await wait(700);
  begin(mac ? "safaridriver" : "WebKitWebDriver", mac ? ["-p", port] : ["--port=" + port]);
  await wait(500);
  const ask = async (method, path, body) => {
    const { value } = await (await fetch(`http://127.0.0.1:${port}/session${path}`, { method, body: body && JSON.stringify(body) })).json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  const { sessionId, capabilities } = await ask("POST", "", { capabilities: { alwaysMatch: mac ? { browserName: "safari" } : { "webkitgtk:browserOptions": linux } } });
  const at = "/" + sessionId, find = async (css) => Object.values(await ask("POST", at + "/element", { using: "css selector", value: css }))[0];
  const evaluate = (fn, given) => ask("POST", at + "/execute/sync", { script: `return (${fn})(...arguments)`, args: [given] });
  return {
    name: `${capabilities.browserName} ${capabilities.browserVersion}`,
    evaluate,
    goto: (url) => ask("POST", at + "/url", { url }),
    waitForFunction: async (fn, given) => {
      for (const end = Date.now() + 30000; Date.now() < end; await wait(50)) if (await evaluate(fn, given).catch(() => false)) return;
      throw new Error("It never was so: " + fn);
    },
    /** A line and Enter */
    write: async (css, text) => ask("POST", `${at}/element/${await find(css)}/value`, { text: text + "\uE007" }),
    close: async () => {
      await ask("DELETE", at).catch(() => {});
      for (const one of started) one.kill();
    },
  };
}
