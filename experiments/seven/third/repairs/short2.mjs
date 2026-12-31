const base = process.argv[2]; const { store, onUpdate } = await import(base + "/dist/index.js"); const { history } = await import(base + "/dist/history.js");
const tick = () => new Promise((r) => setTimeout(r, 0)), mem = async () => { for (let i = 0; i < 4; i++) { await tick(); global.gc(); } return Math.round(process.memoryUsage().heapUsed / 1e5) / 10; };
for (const what of ["nothing", "onUpdate", "history"]) {
  const user = store({ name: "Ann" }), before = await mem();
  for (let i = 0; i < 1000; i++) { const form = store({ user, big: Array.from({ length: 200 }, (_, k) => ({ k })) }); if (what === "onUpdate") onUpdate(form, () => form.user.name + form.big.length); if (what === "history") history(form); if (i % 50 === 0) await tick(); }
  console.log(what, (await mem()) - before, "MB"); user.name = "x"; await tick();
}
