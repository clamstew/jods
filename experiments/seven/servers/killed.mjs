// Eight pages are killed hard, each in the middle of what it gets. Are the others served on?
//   MODULES=<folder with ws> node killed.mjs <port of a server that runs, with the list of blind/task.md>
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const { WebSocket } = createRequire(process.env.MODULES + "/")("ws"), [, me, port, victim] = process.argv, wait = (ms) => new Promise((done) => setTimeout(done, ms));
const open = (heard) => new Promise((done, no) => {
  const socket = new WebSocket(`ws://localhost:${port}/live`);
  socket.on("error", no);
  socket.on("message", (data) => heard(JSON.parse(data)));
  socket.on("open", () => (socket.send('{"hi":"","at":0}'), done(socket)));
});
if (victim) {
  await open(() => {});
  process.send("here");
} else {
  let got = 0, closed = 0, n = Date.now() - 1e6, id = 0;
  const pages = [await open((m) => (got += m.ops?.length ?? 0)), await open(() => {})];
  for (const page of pages) page.on("close", () => closed++);
  const write = () => pages[1].send(JSON.stringify({ ops: [[n++, "me", ["todos", ["r" + ++id]], { id: "r" + id, text: "x".repeat(2000) }, id]] }));
  for (let round = 0; round < 8; round++) {
    const child = spawn(process.execPath, [me, port, "victim"], { stdio: ["ignore", "inherit", "inherit", "ipc"] });
    await new Promise((done) => child.on("message", done));
    for (let k = 0; k < 40; k++) {
      write();
      if (k === 10) child.kill("SIGKILL");
      await wait(3);
    }
  }
  await wait(300);
  got = 0;
  write();
  await wait(300);
  const right = !closed && got > 0;
  console.log(right ? `all right, ${id} tasks` : `WRONG: ${closed ? "a healthy page was closed" : "nothing arrives any more"}`);
  process.exit(right ? 0 : 1);
}
