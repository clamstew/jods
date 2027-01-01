// node open-row.mjs <dist> [seconds] [first]: two tabs save one store, and `open` is one of its cards. Whatever both do, no card is lost
const [, , dist, seconds = 10, first = 1] = process.argv;
globalThis.document = {};
const { store, flush } = await import(`${dist}/index.js`), { persist } = await import(`${dist}/live.js`), wait = (ms) => new Promise((done) => setTimeout(done, ms));
let n = 1, programs = 0, lost = 0;
const pick = (most) => (n = (n * 48271) % 2147483647) % most, until = Date.now() + seconds * 1e3;
for (let seed = +first; Date.now() < until; seed++) {
  n = seed * 7919;
  programs++;
  const saved = new Map(), hear = [[], []], log = [];
  let writer = 0;
  const tell = (key, newValue) => {
    const other = 1 - writer;
    setTimeout(() => hear[other].forEach((fn) => fn({ type: "storage", key, newValue, storageArea: disk })), pick(5));
  };
  const disk = {
    get length() { return saved.size; },
    key: (i) => [...saved.keys()][i] ?? null,
    getItem: (key) => saved.get(key) ?? null,
    setItem(key, newValue) {
      const text = `${newValue}`;
      if (saved.get(key) === text) return;
      saved.set(key, text);
      tell(key, text);
    },
    removeItem(key) {
      if (!saved.delete(key)) return;
      tell(key, null);
    },
  };
  const tabs = [0, 1].map((me) => {
    writer = me;
    globalThis.addEventListener = (type, fn) => type === "storage" && hear[me].push(fn);
    globalThis.removeEventListener = () => {};
    globalThis.localStorage = disk;
    const s = store({ cards: [1, 2, 3].map((id) => ({ id, text: `card ${id}` })), open: null });
    persist(s, "board", disk);
    return s;
  });
  for (let i = 0; i < 25; i++) {
    const me = pick(2), s = tabs[me], at = pick(3), what = pick(4);
    writer = me;
    log.push(`${me}:${["open", "close", "open.text", "card.text"][what]} ${at}`);
    if (what === 0) s.open = s.cards[at];
    else if (what === 1) s.open = null;
    else if (what === 2 && s.open) s.open.text += ".";
    else s.cards[at].text += "!";
    flush();
    if (!pick(3)) await wait(pick(8));
  }
  await wait(20);
  const ids = tabs.map((s) => s.cards.map((card) => card.id).join()).find((ids) => ids !== "1,2,3");
  if (ids && !lost++) console.log(`seed ${seed}: the cards are ${ids}\n${log.join(", ")}`);
}
console.log(`${programs} programs, a card was lost in ${lost}`);
process.exit(lost ? 1 : 0);
