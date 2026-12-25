export {}; // makes this file a module, with names of its own

type Request = { id: string; title: string; flat: number; done: boolean; note: string };
type Page = { requests: Request[]; more: boolean; open: number };

document.querySelector("#app")!.innerHTML = `
  <h1>Repair requests</h1>
  <p><span id="open"></span></p>
  <p>
    <label for="show">Show</label>
    <select id="show"><option value="open">Open</option><option value="done">Done</option><option value="all">All</option></select>
  </p>
  <ul id="list" aria-label="Requests"></ul>
  <p id="state" role="status"></p>
  <button id="more" hidden>Load more</button>
  <button id="again" hidden>Try again</button>`;

const at = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const list = at("list");
const show = at<HTMLSelectElement>("show");
const more = at<HTMLButtonElement>("more");
const again = at<HTMLButtonElement>("again");

async function ask<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (response.ok) return response.json();
  const body = await response.json().catch(() => null);
  throw new Error(body?.error ?? "Could not be saved");
}

let open = 0;
function count(by: number) {
  open += by;
  at("open").textContent = `${open} open`;
}

/** One request, with its own state. The rest of the page never draws it again. */
function makeRow(request: Request) {
  const row = document.createElement("li");
  row.innerHTML = `<strong></strong> <span>Flat ${request.flat}</span>
    <label>Note <input /></label> <button></button> <em></em>`;
  row.querySelector("strong")!.textContent = request.title;
  const note = row.querySelector("input")!;
  const button = row.querySelector("button")!;
  const message = row.querySelector("em")!;
  const drawButton = () => (button.textContent = request.done ? "Open again" : "Done");
  drawButton();
  note.value = request.note;

  async function change(values: Partial<Request>, failed: () => void) {
    message.textContent = "";
    try {
      await ask(`/api/requests/${request.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
    } catch (error) {
      message.textContent = error instanceof TypeError ? "Could not be saved" : (error as Error).message;
      failed();
    }
  }

  function toggle() {
    request.done = !request.done;
    count(request.done ? -1 : 1);
    drawButton();
  }
  button.addEventListener("click", async () => {
    toggle();
    button.disabled = true;
    await change({ done: request.done }, toggle);
    button.disabled = false;
  });

  function saveNote() {
    if (note.value === request.note) return;
    const before = request.note;
    request.note = note.value;
    void change({ note: note.value }, () => (request.note = before));
  }
  note.addEventListener("blur", saveNote);
  note.addEventListener("keydown", (event) => event.key === "Enter" && saveNote());
  return row;
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
let last: string | undefined;
/** Each choice has a number. What belongs to an older one is thrown away. */
let choice = 0;

async function load() {
  const mine = choice;
  more.disabled = true;
  again.hidden = true;
  at("state").textContent = "Loading…";
  const query = new URLSearchParams({ show: show.value, ...(last ? { before: last } : {}) });
  for (const wait of [1000, 3000, 0]) {
    try {
      const page = await ask<Page>(`/api/requests?${query}`);
      if (mine !== choice) return;
      last = page.requests.at(-1)?.id ?? last;
      list.append(...page.requests.map(makeRow));
      open = page.open;
      count(0);
      more.hidden = !page.more;
      more.disabled = false;
      at("state").textContent = list.children.length ? "" : "No requests";
      return;
    } catch {
      if (mine !== choice) return;
      if (wait) await pause(wait);
      if (mine !== choice) return;
    }
  }
  at("state").textContent = "The list could not be loaded";
  more.hidden = true;
  again.hidden = false;
}

function restart() {
  choice++;
  last = undefined;
  list.replaceChildren();
  more.hidden = true;
  void load();
}

show.addEventListener("change", restart);
more.addEventListener("click", load);
again.addEventListener("click", load);
restart();
