import { bikes, type Bike } from "../data/bikes";

const PER_PAGE = 6;
const types = ["City", "Road", "Mountain", "Children"];
const sizes = ["S", "M", "L"];
const orders = [["", "Newest"], ["cheapest", "Cheapest"], ["expensive", "Most expensive"]];

document.querySelector("#app")!.innerHTML = `
  <div id="shop">
    <h1>Bikes</h1>
    <form>
      <label for="type">Type</label>
      <select id="type"><option value="">All</option>${types.map((type) => `<option>${type}</option>`).join("")}</select>
      ${sizes.map((size) => `<label><input type="checkbox" name="size" value="${size}" />${size}</label>`).join(" ")}
      <label for="max">Highest price</label> <input id="max" type="number" min="0" />
      <label for="sort">Order</label>
      <select id="sort">${orders.map(([value, name]) => `<option value="${value}">${name}</option>`).join("")}</select>
      <button type="button" id="clear">Clear</button>
    </form>
    <p id="found"></p>
    <ul id="list" aria-label="Bikes"></ul>
    <button id="previous">Previous</button> <span id="page"></span> <button id="next">Next</button>
  </div>
  <div id="one"></div>`;

const at = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const type = at<HTMLSelectElement>("type");
const max = at<HTMLInputElement>("max");
const sort = at<HTMLSelectElement>("sort");
const boxes = [...document.querySelectorAll<HTMLInputElement>("[name=size]")];

type Place = { type: string; size: string[]; max: string; sort: string; page: number; bike: string };

/** What the address says. Values that make no sense are left out. */
function read(): Place {
  const query = new URLSearchParams(location.search);
  const get = (name: string) => query.get(name) ?? "";
  return {
    type: types.includes(get("type")) ? get("type") : "",
    size: sizes.filter((size) => get("size").split(",").includes(size)),
    max: /^\d+(\.\d+)?$/.test(get("max")) ? get("max") : "",
    sort: orders.some(([value]) => value === get("sort")) ? get("sort") : "",
    page: Math.max(1, Math.floor(Number(get("page")) || 1)),
    bike: get("bike"),
  };
}

function address(place: Partial<Place>) {
  const { type, size, max, sort, page, bike } = { ...read(), ...place };
  const values = { type, size: size.join(), max, sort, page: page > 1 ? String(page) : "", bike };
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return `?${query}`;
}

/** Typing a price is one step: only its first change makes a new one. */
let typing = false;
function go(place: Partial<Place>, how: "push" | "replace" = "push") {
  typing = false;
  history[how === "push" ? "pushState" : "replaceState"](null, "", address(place));
  draw();
}

const element = (tag: string, text: string, more = {}) =>
  Object.assign(document.createElement(tag), { textContent: text, ...more });
const linkTo = (text: string, place: Partial<Place>) => element("a", text, { href: address(place) });

function drawBike(id: string) {
  const bike = bikes.find((bike) => bike.id === id);
  at("one").replaceChildren(
    ...(bike
      ? [element("h1", bike.name), element("p", bike.description), element("p", `$${bike.price}`)]
      : [element("p", "This bike is gone")]),
    linkTo("Back to the list", { bike: "" })
  );
  document.title = bike?.name ?? "Bikes";
}

const byOrder: Record<string, (a: Bike, b: Bike) => number> = {
  "": () => 0,
  cheapest: (a, b) => a.price - b.price,
  expensive: (a, b) => b.price - a.price,
};

function draw() {
  const place = read();
  at("shop").hidden = place.bike !== "";
  at("one").hidden = place.bike === "";
  if (place.bike) return drawBike(place.bike);

  document.title = "Bikes";
  type.value = place.type;
  sort.value = place.sort;
  if (max.value !== place.max) max.value = place.max;
  for (const box of boxes) box.checked = place.size.includes(box.value);

  const found = bikes
    .filter(
      (bike) =>
        (!place.type || bike.type === place.type) &&
        (!place.size.length || place.size.includes(bike.size)) &&
        (!place.max || bike.price <= Number(place.max))
    )
    .sort(byOrder[place.sort]);
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(place.page, pages);
  at("found").textContent = `Bikes found: ${found.length}`;
  at("page").textContent = `Page ${page} of ${pages}`;
  at<HTMLButtonElement>("previous").disabled = page === 1;
  at<HTMLButtonElement>("next").disabled = page === pages;
  at("previous").onclick = () => go({ page: page - 1 });
  at("next").onclick = () => go({ page: page + 1 });
  at("list").replaceChildren(
    ...found.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((bike) => {
      const row = document.createElement("li");
      row.append(linkTo(bike.name, { bike: bike.id }), ` ${bike.type}, ${bike.size}, $${bike.price}`);
      return row;
    })
  );
}

document.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault());
type.addEventListener("change", () => go({ type: type.value, page: 1 }));
sort.addEventListener("change", () => go({ sort: sort.value, page: 1 }));
for (const box of boxes) {
  box.addEventListener("change", () =>
    go({ size: boxes.filter((box) => box.checked).map((box) => box.value), page: 1 })
  );
}
max.addEventListener("input", () => {
  go({ max: max.value, page: 1 }, typing ? "replace" : "push");
  typing = true;
});
max.addEventListener("blur", () => (typing = false));
at("clear").addEventListener("click", () => go({ type: "", size: [], max: "", sort: "", page: 1 }));

at("app").addEventListener("click", (event) => {
  const link = (event.target as Element).closest("a");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
  event.preventDefault();
  typing = false;
  history.pushState(null, "", link.href);
  draw();
});
addEventListener("popstate", () => {
  typing = false;
  draw();
});
draw();
