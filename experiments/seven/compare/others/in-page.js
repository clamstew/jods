// Runs in the page, before the app. `model` has the rows as they should be. bench.check() proves that an app is right,
// bench.time() says how long it needs. Both use the same eight changes
{
  const words = ["acorn", "nut", "leaf", "pond", "duck", "hoodie", "branch"];
  let next = 1, model = [], on = 0;
  const make = (count) => Array.from({ length: count }, () => ({ id: next, label: `${words[next % 7]} ${next++}` }));
  const copy = (rows) => rows.map((row) => ({ ...row })); // some libraries change these objects
  const body = () => document.querySelector("tbody, x-body");

  // Each one changes the model, and returns the call for the app
  const changes = {
    set: (count) => {
      const rows = make(count);
      model = copy(rows);
      on = 0;
      return () => { app.select(0); app.set(rows); };
    },
    create: () => {
      const rows = make(1000);
      model = copy(rows);
      return () => app.set(rows);
    },
    edit: (at) => {
      const { id } = model[at];
      model[at].label += "!";
      return () => app.edit(id);
    },
    tenth: () => {
      model.forEach((row, i) => i % 10 || (row.label += "!"));
      return () => app.tenth();
    },
    select: (at) => {
      const id = on = model[at].id;
      return () => app.select(id);
    },
    swap: () => {
      [model[1], model[998]] = [model[998], model[1]];
      return () => app.swap();
    },
    reverse: () => {
      model.reverse();
      return () => app.reverse();
    },
    remove: (at) => {
      const [{ id }] = model.splice(at, 1);
      return () => app.remove(id);
    },
    add: () => {
      const rows = make(1000);
      model.push(...copy(rows));
      return () => app.add(rows);
    },
  };

  // Every change runs in a click, as when somebody presses a button: React draws only then at once
  let run;
  const button = document.createElement("button");
  button.addEventListener("click", () => run());
  // After all microtasks. By then each of these libraries has drawn
  const task = () => new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = done;
    port2.postMessage(0);
  });
  const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  const change = async (name, value) => {
    run = changes[name](value);
    button.click();
    await task();
  };
  /** A page with 1,000 new rows. The `x` in the page is no part of it */
  const full = () => change("set", 1000);

  /** What is on the page, without what nobody sees: comments, and an empty class */
  const shown = () => body().closest("table, x-table").outerHTML.replace(/<!--[^]*?-->| class=""/g, "").replaceAll("x-table", "table").replaceAll("x-body", "tbody").replaceAll("x-row", "tr");
  const expected = () => `<table><tbody>${model.map(({ id, label }) => `<tr${id === on ? ' class="on"' : ""}><td>${id}</td><td>${label}</td><td><button>x</button></td></tr>`).join("")}</tbody></table>`;

  async function check() {
    document.body.hidden = true; // nothing to draw, so it is quick
    let nodes = new Map(), said = 0; // nodes: all elements of the row of each id
    const owner = new WeakMap(); // owner: the id that an element was made for
    const right = (what) => {
      const is = shown(), should = expected();
      if (is !== should) {
        const at = [...should].findIndex((letter, i) => letter !== is[i]);
        throw Error(`${what}: the page has …${is.slice(at - 30, at + 60)}…, and it should be …${should.slice(at - 30, at + 60)}…`);
      }
      const now = new Map();
      [...body().children].forEach((tr, i) => {
        const { id } = model[i], all = [tr, ...tr.querySelectorAll("*")], before = nodes.get(id);
        now.set(id, all);
        all.forEach((el, k) => {
          if (before && before[k] !== el) throw Error(`${what}: row ${id} has another <${el.localName}>`);
          if ((owner.get(el) ?? id) !== id) throw Error(`${what}: row ${id} has the <${el.localName}> of row ${owner.get(el)}`);
          owner.set(el, id);
        });
      });
      nodes = now;
      said++;
    };
    const step = async (name, value) => {
      await change(name, value);
      right(`${name} ${value ?? ""}`);
    };
    await step("set", 1000);
    // The changes that are timed, each three times, and then in an order by chance. It is the same for all
    for (const name of ["create", "edit", "tenth", "select", "swap", "reverse", "remove", "add"])
      for (let i = 0; i < 3; i++) {
        await step("set", 1000);
        if (i) await step("select", 1); // with a selected row too: it goes along
        await step(name, 300 + i);
      }
    let seed = 7;
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
    await step("set", 1000);
    for (let i = 0; i < 150; i++) {
      const name = ["edit", "tenth", "select", "swap", "reverse", "remove", "remove", "add", "create", "click"][random(10)];
      if (model.length > 3000 || (name === "swap" && model.length < 999)) await step("set", 1000);
      else if (name === "click") {
        // The button in a row takes that row away
        const at = random(model.length), [{ id }] = model.splice(at, 1);
        body().children[at].querySelector("button").click();
        await task();
        right(`the button of row ${id}`);
      } else await step(name, random(model.length));
    }
    return said;
  }

  const middle = (all) => [...all].sort((a, b) => a - b)[all.length >> 1];
  async function time() {
    const result = {};
    const test = async (name, times, before, value) => {
      const all = [], script = [];
      for (let i = 0; i < times + 3; i++) {
        await before();
        run = changes[name](value + i);
        await frame();
        const from = performance.now();
        button.click();
        await task();
        const drawn = performance.now();
        void document.body.offsetHeight; // the browser also places everything
        const to = performance.now();
        // The first three warm up
        if (i >= 3) all.push(to - from), script.push(drawn - from);
        const { children } = body(), { length } = model;
        for (const at of [0, 1, 2, value + i, 500, 990, 998, 999, length - 1]) {
          const row = model[at % length], tr = children[at % length];
          if (children.length !== length || tr.textContent !== `${row.id}${row.label}x` || (tr.className === "on") !== (row.id === on)) throw Error(`wrong page after ${name}`);
        }
      }
      result[name] = [middle(all), middle(script)];
    };
    const same = async () => { if (model.length !== 1000) await full(); };
    await test("create", 9, () => change("set", 0), 0);
    await full();
    await test("edit", 15, same, 499);
    await test("tenth", 9, same, 0);
    await test("select", 15, same, 299);
    await test("swap", 9, same, 0);
    await test("reverse", 9, same, 0);
    await change("set", 1012);
    await test("remove", 9, () => {}, 399); // 12 rows, one after the other, until there are 1,000
    await test("add", 9, full, 0);
    return result;
  }

  /** For the memory: 1,000 rows, and one of them has changed. What this file itself needs is small. */
  async function thousand() {
    app.set(Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, label: "acorn " + (i + 1) })));
    await frame();
    app.edit(500);
    await frame();
    await frame();
    if (body().children.length !== 1000 || !body().children[499].textContent.includes("500!")) throw Error("wrong page in the memory test");
  }
  window.bench = { check, time, thousand };
}
