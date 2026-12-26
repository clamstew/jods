import { html, render } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";
import { bikes, type Bike } from "../../../../../main/bench/agents/tasks/bikes/files/data/bikes";

const types = ["City", "Road", "Mountain", "Children"];
const allSizes = ["S", "M", "L"];
const noChoice = () => ({ type: "", sizes: [] as string[], max: null as number | null, sort: "" });

/** What the page shows. The address of the browser always says the same. */
const view = { ...noChoice(), page: 1, bike: "" };

function found() {
  const { type, sizes, max, sort } = view;
  const list = bikes.filter(
    (bike) =>
      (!type || bike.type === type) &&
      (!sizes.length || sizes.includes(bike.size)) &&
      (max === null || bike.price <= max)
  );
  if (sort === "cheapest") list.sort((a, b) => a.price - b.price);
  if (sort === "expensive") list.sort((a, b) => b.price - a.price);
  return list;
}
const pages = () => Math.max(1, Math.ceil(found().length / 6));
const shownBike = () => bikes.find((bike) => bike.id === view.bike);

/** The address of what the page shows, or of a bike. */
function address(bike = view.bike) {
  const { type, sizes, max, sort, page } = view;
  const size = allSizes.filter((size) => sizes.includes(size)).join();
  const all = { type, size, max: max ?? "", sort, page: page > 1 ? page : "", bike };
  const given = Object.entries(all).filter(([, value]) => value !== "");
  return `?${new URLSearchParams(given.map(([name, value]) => [name, String(value)]))}`;
}

function readAddress() {
  const params = new URLSearchParams(location.search);
  const text = (name: string) => params.get(name) ?? "";
  const number = (name: string) => (/^\d+$/.test(text(name)) ? Number(text(name)) : null);
  Object.assign(view, {
    type: types.includes(text("type")) ? text("type") : "",
    sizes: allSizes.filter((size) => text("size").split(",").includes(size)),
    max: number("max"),
    sort: ["cheapest", "expensive"].includes(text("sort")) ? text("sort") : "",
    bike: text("bike"),
  });
  go({ page: number("page") || 1 }, "replaceState");
}

/** Changes what the page shows. This is one step for the "Back" button of the browser. */
function go(change: Partial<typeof view>, how: "pushState" | "replaceState" = "pushState") {
  Object.assign(view, change);
  view.page = Math.min(view.page, pages());
  if (address() !== (location.search || "?")) history[how](null, "", address());
  update();
  document.title = view.bike ? (shownBike()?.name ?? "This bike is gone") : "Bikes";
}

const choose = () => go({ page: 1 });

let isTyping = false;
function typePrice() {
  go({ page: 1 }, isTyping ? "replaceState" : "pushState");
  isTyping = true;
}

function toggleSize(size: string) {
  if (view.sizes.includes(size)) view.sizes = view.sizes.filter((other) => other !== size);
  else view.sizes.push(size);
  choose();
}

const value = (event: Event) => (event.target as HTMLInputElement).value;

const link = (bike: string, text: string) => html`
  <a
    href=${address(bike)}
    @click=${(event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return; // a new tab or window
      event.preventDefault();
      go({ bike });
    }}
    >${text}</a
  >
`;

const choices = () => html`
  <label>
    Type
    <select
      @input=${(event: Event) => {
        view.type = value(event);
        choose();
      }}
    >
      <option value="" .selected=${live(!view.type)}>All</option>
      ${types.map((type) => html`<option .selected=${live(type === view.type)}>${type}</option>`)}
    </select>
  </label>
  ${allSizes.map(
    (size) => html`
      <label>
        <input
          type="checkbox"
          .checked=${live(view.sizes.includes(size))}
          @change=${() => toggleSize(size)}
        />
        ${size}
      </label>
    `
  )}
  <label>
    Highest price
    <input
      type="number"
      min="0"
      .value=${live(view.max === null ? "" : String(view.max))}
      @input=${(event: Event) => {
        view.max = value(event) === "" ? null : Number(value(event));
        typePrice();
      }}
      @blur=${() => (isTyping = false)}
    />
  </label>
  <label>
    Order
    <select
      .value=${live(view.sort)}
      @input=${(event: Event) => {
        view.sort = value(event);
        choose();
      }}
    >
      <option value="">Newest</option>
      <option value="cheapest">Cheapest</option>
      <option value="expensive">Most expensive</option>
    </select>
  </label>
  <button @click=${() => go({ ...noChoice(), page: 1 })}>Clear</button>
`;

const list = () => html`
  ${choices()}
  <p>Bikes found: ${found().length}</p>
  <ul aria-label="Bikes">
    ${repeat(
      found().slice(view.page * 6 - 6, view.page * 6),
      (bike) => bike.id,
      (bike) => html`
        <li>${link(bike.id, bike.name)} ${bike.type}, ${bike.size}, $${bike.price}</li>
      `
    )}
  </ul>
  <button ?disabled=${view.page === 1} @click=${() => go({ page: view.page - 1 })}>Previous</button>
  <span>Page ${view.page} of ${pages()}</span>
  <button ?disabled=${view.page === pages()} @click=${() => go({ page: view.page + 1 })}>
    Next
  </button>
`;

const details = (bike?: Bike) => html`
  ${
    bike
      ? html`
          <h1>${bike.name}</h1>
          <p>${bike.description}</p>
          <p>$${bike.price}</p>
        `
      : html`<p>This bike is gone</p>`
  }
  ${link("", "Back to the list")}
`;

function update() {
  render(view.bike ? details(shownBike()) : list(), document.querySelector<HTMLElement>("#app")!);
}

addEventListener("popstate", readAddress);
readAddress();
