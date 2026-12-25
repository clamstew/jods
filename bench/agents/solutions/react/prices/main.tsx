import { StrictMode, memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { parts, type Part } from "../data/parts";

const ROW = 40; // pixels
const HEIGHT = 520;
const groups = [...new Set(parts.map(({ group }) => group))];
const dollars = (cents: number) => (cents / 100).toFixed(2);
const small = new Map(parts.map(({ id, name }) => [id, name.toLowerCase()]));

/** New prices, by the id of the part. A part that is not here has its old price. */
type Prices = ReadonlyMap<string, number>;

function withPrice(prices: Map<string, number>, part: Part, price: number) {
  if (price === part.price) prices.delete(part.id);
  else prices.set(part.id, price);
  return prices;
}

function App() {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [prices, setPrices] = useState<Prices>(new Map());
  const [percent, setPercent] = useState("");
  const [top, setTop] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const found = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return parts.filter(
      (part) =>
        (!group || part.group === group) &&
        (!onlyChanged || prices.has(part.id)) &&
        words.every((word) => small.get(part.id)!.includes(word))
    );
  }, [search, group, onlyChanged, onlyChanged && prices]);

  useLayoutEffect(() => {
    box.current!.scrollTop = 0;
    setTop(0);
  }, [search, group, onlyChanged]);

  const setPrice = useCallback(
    (part: Part, price: number) => setPrices((old) => withPrice(new Map(old), part, price)),
    []
  );

  function changeFound() {
    const factor = 1 + Number(percent) / 100;
    if (!percent || !(factor > 0)) return;
    const next = new Map(prices);
    for (const part of found) withPrice(next, part, Math.round((prices.get(part.id) ?? part.price) * factor));
    setPrices(next);
  }

  // Only the rows on the screen, and some around them, are in the page.
  const first = Math.max(0, Math.floor(top / ROW) - 5);
  const visible = found.slice(first, first + HEIGHT / ROW + 10);

  return (
    <main>
      <p>
        <label>Search <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>{" "}
        <label>
          Group{" "}
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All</option>
            {groups.map((group) => (
              <option key={group}>{group}</option>
            ))}
          </select>
        </label>{" "}
        <label>
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
          Only changed
        </label>
      </p>
      <p>
        <label>Percent <input type="number" value={percent} onChange={(e) => setPercent(e.target.value)} /></label>{" "}
        <button onClick={changeFound}>Change prices</button>{" "}
        <button onClick={() => setPrices(new Map())}>Reset all</button>
      </p>
      <p>Found: {found.length}</p>
      <p>Changed: {prices.size}</p>
      <div ref={box} style={{ height: HEIGHT, overflow: "auto" }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        <div role="list" aria-label="Parts" style={{ height: found.length * ROW, position: "relative" }}>
          {visible.map((part, i) => (
            <Row key={part.id} part={part} at={first + i} price={prices.get(part.id) ?? part.price} onPrice={setPrice} />
          ))}
        </div>
      </div>
    </main>
  );
}

type RowProps = { part: Part; at: number; price: number; onPrice: (part: Part, price: number) => void };

const Row = memo(function Row({ part, at, price, onPrice }: RowProps) {
  /** What is being typed. */
  const [draft, setDraft] = useState<string | null>(null);

  function take() {
    if (draft === null) return;
    const cents = Math.round(Number(draft) * 100);
    if (draft.trim() && cents > 0) onPrice(part, cents);
    setDraft(null);
  }

  return (
    <div role="listitem" style={{ position: "absolute", top: at * ROW, height: ROW }}>
      <span>{part.name}</span> <small>{part.group}</small>{" "}
      <input
        aria-label="Price"
        size={8}
        value={draft ?? dollars(price)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={take}
        onKeyDown={(e) => e.key === "Enter" && take()}
      />
      {price !== part.price && (
        <>
          {" "}
          <em>was ${dollars(part.price)}</em> <button onClick={() => onPrice(part, part.price)}>Reset</button>
        </>
      )}
    </div>
  );
});

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
