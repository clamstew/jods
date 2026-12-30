import { store, JodsElement, html, history, persist, sync, serve } from "./jods.js";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const $ = (id) => document.getElementById(id);
const say = (text) => ($("say").textContent = text);

// ---- What the page plays: a disk for each device, and a network that can be off or slow

const disk = (() => {
  try {
    sessionStorage.setItem("try", "1");
    sessionStorage.removeItem("try");
    return sessionStorage;
  } catch {
    // This frame has no storage. A reload of a phone still works, a reload of the page starts again
    return { getItem(k) { return this[k] ?? null; }, setItem(k, v) { this[k] = v; }, removeItem(k) { delete this[k]; } };
  }
})();
const net = store({ slow: false, Pip: { plane: false }, Dewey: { plane: false } });
const lines = {}; // who: closes the connection

/** A connection from a phone to the server, like a WebSocket: messages need a moment, and stay in order. */
function dial(who) {
  const phone = new EventTarget(), server = new EventTarget(), ends = [phone, server], wire = $("wire-" + who);
  const close = () => {
    if (phone.readyState === 3) return;
    wire.classList.add("cut");
    ends.forEach((end) => (end.readyState = 3));
    ends.forEach((end) => end.dispatchEvent(new Event("close")));
  };
  ends.forEach((end, i) => {
    let last = 0;
    Object.assign(end, { readyState: 0, close, send(data) {
      const ms = net.slow ? 2000 : 220, now = performance.now(), at = (last = Math.max(last, now + ms)) - now;
      const dot = document.createElement("i");
      dot.className = i ? "back" : "";
      dot.style.setProperty("--ms", ms + "ms");
      wire.append(dot);
      setTimeout(() => {
        dot.remove();
        if (end.readyState === 1) ends[1 - i].dispatchEvent(new MessageEvent("message", { data }));
      }, at);
    } });
  });
  setTimeout(() => {
    if (net[who].plane || phone.readyState) return close();
    wire.classList.remove("cut");
    ends.forEach((end) => (end.readyState = 1));
    serve(board, server, { canWrite: (path, value) => !/\bcat\b/i.test(JSON.stringify(value)) });
    phone.dispatchEvent(new Event("open"));
  }, 150);
  lines[who] = close;
  return phone;
}
function airplane(who, on) {
  net[who].plane = on;
  if (on) lines[who]();
  else dispatchEvent(new Event("online")); // a real phone says so too
}

// ---- The server

const first = [
  { id: 1, text: "Fix the lid of the jar", done: false, by: "pip" },
  { id: 2, text: "Count the acorns", done: true, by: "pip" },
  { id: 3, text: "Learn to swim", done: false, by: "dewey" },
];
let board;
function startServer() {
  board = store({ tasks: structuredClone(first) });
  persist(board, "server", disk); // on a real server: persist(board, "board.jsonl")
}
startServer();

// ---- A phone

class TeamPhone extends JodsElement {
  static props = { who: "", board: null, closed: false };
  onconnect() {
    this.open();
  }
  open() {
    const board = store({ tasks: [] });
    this.mine = history(board);
    this.saving = persist(board, this.who, disk);
    this.server = sync(board, () => dial(this.who));
    this.board = board;
    this.closed = false;
  }
  close() {
    this.saving();
    this.server();
    this.closed = true;
  }
  async reload() {
    this.close();
    await wait(800);
    this.open();
  }
  add(text) {
    this.board.tasks.unshift({ id: crypto.randomUUID(), text, done: false, by: this.who.toLowerCase() }); // on top, where you see it
  }
  render() {
    const { who, board, mine, server } = this, { tasks } = board;
    if (this.closed) return html`<p class="closed">Opening …</p>`;
    this.classList.toggle("off", !server.open);
    return html`
      <header style=${`--who:var(--${who.toLowerCase()})`}>
        <div><b>${who}</b><small>${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</small></div>
        <label class="plane" title="Airplane mode">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 15.5v-2L13.5 8.500V3.200a1.500 1.500 0 0 0-3 0v5.300l-8 5v2l8-2.500v5.300l-2 1.500v1.500l3.500-1 3.500 1v-1.500l-2-1.500V13z" /></svg>
          <input type="checkbox" role="switch" aria-label=${`Airplane mode of ${who}`} .checked=${net[who].plane} @change=${(e) => airplane(who, e.target.checked)} />
        </label>
      </header>
      <form @submit=${(e) => { e.preventDefault(); this.add(e.target.text.value); e.target.reset(); }}>
        <input name="text" aria-label=${`New for the board, by ${who}`} placeholder="What is to do?" autocomplete="off" required /><button>Add</button>
      </form>
      <ul>
        ${tasks.map((task) => html`
          <li key=${task.id} class=${task.done ? "done" : ""} style=${`--by:var(--${task.by})`}>
            <input type="checkbox" aria-label=${`Done: ${task.text}`} .checked=${task.done} @change=${(e) => (task.done = e.target.checked)} />
            <input aria-label="Text" .value=${task.text} @input=${(e) => (task.text = e.target.value)} />
            <button aria-label=${`Delete ${task.text}`} @click=${() => tasks.splice(tasks.indexOf(task), 1)}>×</button>
          </li>`)}
      </ul>
      <nav>
        <button ?disabled=${!mine.canUndo} @click=${() => mine.undo()}>Undo</button>
        <button ?disabled=${!mine.canRedo} @click=${() => mine.redo()}>Redo</button>
        <button @click=${() => this.reload()}>Reload</button>
      </nav>`;
  }
}
TeamPhone.define("team-phone");
const [pip, dewey] = document.querySelectorAll("team-phone");

function restart() {
  Object.values(lines).forEach((close) => close());
  startServer();
}
async function again() {
  for (const phone of [pip, dewey]) phone.close();
  for (const key of Object.keys(disk)) if (key.startsWith("jods:")) disk.removeItem(key);
  net.Pip.plane = net.Dewey.plane = false;
  startServer();
  await wait(300);
  for (const phone of [pip, dewey]) phone.open();
}

// ---- The four things to try

/** Types in the field of a task, letter by letter, as somebody would. So undo takes it back as one step. */
const type = async (phone, task, text) => {
  const field = phone.querySelectorAll("li input:not([type])")[phone.board.tasks.indexOf(task)];
  const put = (value, inputType) => {
    field.value = value;
    field.dispatchEvent(new InputEvent("input", { inputType, bubbles: true }));
    return wait(60);
  };
  while (!text.startsWith(field.value)) await put(field.value.slice(0, -1), "deleteContentBackward");
  while (field.value !== text) await put(text.slice(0, field.value.length + 1), "insertText");
};
/** The same task on another phone. */
const same = (phone, { id }) => phone.board.tasks.find((task) => task.id === id);
const online = async () => {
  for (const phone of [pip, dewey]) if (net[phone.who].plane) airplane(phone.who, false);
  while (!pip.server.open || !dewey.server.open || pip.server.waiting || dewey.server.waiting) await wait(100);
};
const shows = {
  async offline() {
    say("Both phones are in airplane mode.");
    airplane("Pip", true), airplane("Dewey", true);
    await wait(1800);
    const [task] = pip.board.tasks;
    say("Pip ticks a task and adds one.");
    task.done = true;
    await wait(900);
    pip.add("Buy honey");
    await wait(1800);
    say("Dewey changes the text of the same task.");
    await type(dewey, same(dewey, task), task.id === 1 ? "Fix the lid with a new screw" : task.text + ", please");
    await wait(1600);
    say("Now both are online again …");
    await online();
    await wait(600);
    say("Both have all of it: the tick, the new text and the new task.");
  },
  async undo() {
    say("Pip changes a text.");
    const [task] = pip.board.tasks;
    await type(pip, task, task.text + " today");
    await wait(1400);
    say("Meanwhile Dewey ticks the same task, and adds one.");
    same(dewey, task).done = true;
    await wait(700);
    dewey.add("Clean the pond");
    await wait(2400);
    say("Now Pip taps Undo …");
    await wait(1400);
    pip.mine.undo();
    await wait(1400);
    say("Only Pip’s text went back. What Dewey did is still there.");
  },
  async no() {
    say("Pip wants a cat. It shows at once.");
    const { slow } = net;
    net.slow = true;
    pip.add("Get a cat");
    await wait(2800);
    say("But this server does not take cats …");
    while (pip.server.waiting) await wait(100);
    net.slow = slow;
    say("… so it is gone again. Dewey never saw it.");
  },
  async closed() {
    say("Dewey is in airplane mode and adds a task.");
    airplane("Dewey", true);
    await wait(1200);
    dewey.add("Ask Pip about the jar");
    await wait(2200);
    say("Dewey closes the app, and opens it again.");
    await dewey.reload();
    await wait(2400);
    say("The task is still there, and still not sent. Now Dewey is online …");
    await wait(1600);
    await online();
    await wait(400);
    say("… and Pip has it.");
  },
};
let playing = false, next = 0;
document.addEventListener("click", async ({ target }) => {
  const button = target.closest("button"), show = button?.dataset.show, copy = button?.dataset.copy;
  if (copy) {
    try {
      await navigator.clipboard.writeText($(copy).textContent);
      button.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren($(copy));
    }
  }
  if (show) play(show);
});
async function play(show) {
  if (playing) return;
  playing = true;
  const all = document.querySelectorAll("[data-show], #next"), names = Object.keys(shows);
  all.forEach((b) => (b.disabled = true));
  scrollTo({ top: 0, behavior: "smooth" });
  try {
    await online();
    if (pip.board.tasks.length < 3) await again(), await wait(300), await online();
    await shows[show]();
  } finally {
    playing = false;
    next = (names.indexOf(show) + 1) % names.length;
    all.forEach((b) => (b.disabled = false));
    $("next").textContent = "Next";
  }
}
$("next").onclick = () => play(Object.keys(shows)[next]);
$("restart").onclick = () => {
  restart();
  say("The server starts again, with what is in its file. The phones find it by themselves.");
};
$("slow").onclick = ({ target }) => {
  net.slow = !net.slow;
  target.setAttribute("aria-pressed", net.slow);
  target.textContent = "Slow network: " + (net.slow ? "on" : "off");
  say(net.slow ? "Each message needs two seconds now. The phones wait for nobody." : "The network is fast again.");
};
$("again").onclick = async () => {
  await again();
  say("All is as it was at first.");
};

// ---- The code and the sizes

$("page").textContent = `PAGE_CODE`;
$("serve").textContent = `SERVER_CODE`;
const sizes = [["jods 7", JODS_KB, 1], ["Preact and Yjs", YJS_KB]], most = Math.max(...sizes.map(([, kb]) => kb));
$("bars").innerHTML = sizes.map(([name, kb, own]) => `<div class="${own ? "own" : ""}"><dt><span>${name}</span><span>${kb.toFixed(1)} kB</span></dt><dd style="width:${(kb / most) * 100}%"></dd></div>`).join("");
