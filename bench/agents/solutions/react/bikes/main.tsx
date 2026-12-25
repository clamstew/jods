import { StrictMode, useEffect, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { bikes } from "../data/bikes";

const types = ["City", "Road", "Mountain", "Children"];
const sizes = ["S", "M", "L"];
const orders = { cheapest: "Cheapest", expensive: "Most expensive" };

type Values = Record<string, string | undefined>;

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
/** A price is being typed. Its first change is a new step, and more digits belong to that step. */
let typing = false;
addEventListener("popstate", () => {
  typing = false;
  tell();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function addressWith(values: Values) {
  const url = new URL(location.href);
  for (const [name, value] of Object.entries(values)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  return url.pathname + url.search;
}

function go(values: Values, replace = false) {
  typing = false;
  if (replace) history.replaceState(null, "", addressWith(values));
  else history.pushState(null, "", addressWith(values));
  tell();
}

function Link({ to, children }: { to: Values; children: ReactNode }) {
  const click = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(to);
  };
  return (
    <a href={addressWith(to)} onClick={click}>
      {children}
    </a>
  );
}

function App() {
  const search = useSyncExternalStore(subscribe, () => location.search);
  const query = new URLSearchParams(search);
  const bike = query.get("bike");
  return bike ? <One id={bike} /> : <Shop query={query} />;
}

function One({ id }: { id: string }) {
  const bike = bikes.find((bike) => bike.id === id);
  useEffect(() => {
    document.title = bike ? bike.name : "Bikes";
  }, [bike]);
  return (
    <article>
      {bike ? (
        <>
          <h1>{bike.name}</h1>
          <p>{bike.description}</p>
          <p>${bike.price}</p>
        </>
      ) : (
        <p>This bike is gone</p>
      )}
      <Link to={{ bike: undefined }}>Back to the list</Link>
    </article>
  );
}

function Shop({ query }: { query: URLSearchParams }) {
  useEffect(() => {
    document.title = "Bikes";
  }, []);
  const value = (name: string, allowed: string[]) => allowed.find((other) => other === query.get(name)) ?? "";
  const type = value("type", types);
  const sort = value("sort", Object.keys(orders));
  const chosen = sizes.filter((size) => query.get("size")?.split(",").includes(size));
  const max = Number.isNaN(Number(query.get("max"))) ? "" : (query.get("max") ?? "");

  const choose = (values: Values) => go({ ...values, page: undefined });

  let found = bikes.filter(
    (bike) =>
      (type === "" || bike.type === type) &&
      (chosen.length === 0 || chosen.includes(bike.size)) &&
      (max === "" || bike.price <= Number(max))
  );
  if (sort === "cheapest") found = found.toSorted((a, b) => a.price - b.price);
  if (sort === "expensive") found = found.toSorted((a, b) => b.price - a.price);

  const pages = Math.ceil(found.length / 6) || 1;
  const wanted = Number(query.get("page"));
  const page = Number.isInteger(wanted) && wanted > 0 ? Math.min(wanted, pages) : 1;

  return (
    <main>
      <label>
        Type{" "}
        <select value={type} onChange={(event) => choose({ type: event.target.value })}>
          <option value="">All</option>
          {types.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      {sizes.map((size) => (
        <label key={size}>
          <input
            type="checkbox"
            checked={chosen.includes(size)}
            onChange={(event) =>
              choose({
                size: sizes
                  .filter((other) => (other === size ? event.target.checked : chosen.includes(other)))
                  .join(),
              })
            }
          />
          {size}
        </label>
      ))}
      <label>
        Highest price{" "}
        <input
          type="number"
          value={max}
          onChange={(event) => {
            go({ max: event.target.value, page: undefined }, typing);
            typing = true;
          }}
          onBlur={() => (typing = false)}
        />
      </label>
      <label>
        Order{" "}
        <select value={sort} onChange={(event) => choose({ sort: event.target.value })}>
          <option value="">Newest</option>
          {Object.entries(orders).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => choose({ type: "", size: "", max: "", sort: "" })}>Clear</button>
      <p>Bikes found: {found.length}</p>
      <ul aria-label="Bikes">
        {found.slice(page * 6 - 6, page * 6).map((bike) => (
          <li key={bike.id}>
            <h2>
              <Link to={{ bike: bike.id }}>{bike.name}</Link>
            </h2>
            <p>
              {bike.type} · Size {bike.size} · ${bike.price}
            </p>
          </li>
        ))}
      </ul>
      <button disabled={page === 1} onClick={() => go({ page: String(page - 1) })}>
        Previous
      </button>
      <p>
        Page {page} of {pages}
      </p>
      <button disabled={page === pages} onClick={() => go({ page: String(page + 1) })}>
        Next
      </button>
    </main>
  );
}

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
