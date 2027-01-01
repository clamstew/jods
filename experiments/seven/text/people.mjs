// People type in one text at the same time. Each letter is used only once, so each one that is lost, or there twice, can be counted.
//   node people.mjs
import { diff, merge } from "./merge.mjs";

const random = (seed) => () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const TYPING = 20_000; // for so long, in milliseconds

/** rule: "merge", or "last": the text that the server gets last counts, as in jods/live today. ms: one way to the server. breaks: lines break */
function run(seed, { people, ms, breaks, rule = "merge" }) {
  const r = random(seed), queue = [], typed = new Set(), removed = new Set();
  let now = 0, count = 0, letter = 0x4e00;
  const later = (time, what) => queue.push({ time: now + time, n: count++, what });
  const start = Array.from({ length: 168 }, (_, i) => String.fromCharCode(0x3400 + i)).join("");

  // The server. texts: what the text was at each number. It needs those of the last seconds. taken: which texts of whom it has
  const server = { text: start, n: 0, texts: new Map([[0, start]]), taken: new Set() }, pages = [];

  for (let p = 0; p < people; p++) {
    // text: what this person sees. known, n: the last text of the server, and its number. sent: what is on its way, at most one
    const page = { text: start, known: start, n: 0, sent: undefined, online: true, caret: Math.floor(r() * start.length) };
    const far = ms * (0.5 + r()), last = [0, 0];
    let line = 0, sends = 0;
    pages.push(page);

    /** One message. They arrive in order, or not at all if the line breaks */
    const post = (way, what) => {
      const on = line;
      last[way] = Math.max(now + far * (0.7 + 0.6 * r()), last[way] + 0.01);
      later(last[way] - now, () => line === on && page.online && what());
    };
    const show = (text) => {
      const { plus, gone } = diff(page.text, text);
      let { caret } = page;
      for (const i in plus) if (i < page.caret) caret += plus[i].length;
      for (const i of gone) if (i < page.caret) caret--;
      Object.assign(page, { text, caret });
    };
    const send = () => {
      if (page.sent || page.text === page.known || !page.online) return;
      page.sent = { name: `${p}:${sends++}`, text: page.text, n: page.n };
      again();
    };
    const again = () => {
      const { sent } = page;
      post(0, () => {
        // What the server does
        if (rule === "last") server.text = sent.text;
        else if (!server.taken.has(sent.name)) server.text = merge(server.texts.get(sent.n), server.text, sent.text);
        server.taken.add(sent.name);
        server.texts.set(++server.n, server.text);
        const { text, n } = server;
        for (const other of pages) if (other !== page) other.hear(text, n);
        post(1, () => {
          // The answer. What was typed meanwhile comes on top
          show(rule === "last" ? (page.text === sent.text ? text : page.text) : merge(sent.text, text, page.text));
          Object.assign(page, { known: text, n, sent: undefined });
          send();
        });
      });
    };
    /** Somebody else wrote. While ours is on its way the answer to that has all in it */
    page.hear = (text, n) => post(1, () => {
      if (page.sent) return;
      show(merge(page.known, text, page.text));
      Object.assign(page, { known: text, n });
      send();
    });

    const type = () => {
      if (now > TYPING) return;
      if (r() < 0.05) page.caret = Math.floor(r() * (page.text.length + 1));
      const at = page.caret;
      if (r() < 0.15 && at > 0) {
        removed.add(page.text[at - 1]);
        page.text = page.text.slice(0, at - 1) + page.text.slice(at);
        page.caret--;
      } else {
        const c = String.fromCharCode(letter++);
        typed.add(c);
        page.text = page.text.slice(0, at) + c + page.text.slice(at);
        page.caret++;
      }
      send();
      later(60 + r() * 240, type);
    };
    later(r() * 300, type);

    const cut = () => {
      if (now > TYPING) return;
      page.online = false;
      line++;
      later(r() * 3000, () => {
        page.online = true;
        if (page.sent) again();
        else page.hear(server.text, server.n);
      });
      later(4000 + r() * 6000, cut);
    };
    if (breaks) later(r() * 6000, cut);
  }

  while (queue[0]) {
    queue.sort((a, b) => a.time - b.time || a.n - b.n);
    const next = queue.shift();
    now = next.time;
    next.what();
  }
  const there = new Set(server.text), lost = [...start, ...typed].filter((c) => !removed.has(c) && !there.has(c)).length;
  return { typed: typed.size, lost, twice: server.text.length - there.size, different: pages.filter((page) => page.text !== server.text).length };
}

console.log("| | Letters typed | Lost | Twice | Pages that end different |\n| --- | --- | --- | --- | --- |");
for (const [name, how] of Object.entries({
  "The later text wins, as today. 2 people, 100 ms": { people: 2, ms: 100, rule: "last" },
  "Merged. 2 people, 100 ms": { people: 2, ms: 100 },
  "Merged. 5 people, 400 ms": { people: 5, ms: 400 },
  "Merged. 4 people, 300 ms, and their lines break": { people: 4, ms: 300, breaks: true },
})) {
  const all = { typed: 0, lost: 0, twice: 0, different: 0 };
  for (let i = 1; i <= 200; i++) for (const [k, n] of Object.entries(run(i * 7919, how))) all[k] += n;
  console.log(`| ${name} | ${Object.values(all).map((n) => n.toLocaleString("en")).join(" | ")} |`);
}
