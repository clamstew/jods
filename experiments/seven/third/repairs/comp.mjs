const base = process.argv[2]; const { store, json, computed } = await import(base + "/dist/index.js");
const form = store({ text: "a,b" }); form.tags = computed(() => form.text.split(","));
const draft = store(json(form)); draft.tags.push("x");
console.log("form.tags", JSON.stringify(form.tags), "json", JSON.stringify(json(form)), "expected a,b");
const { n } = { n: 1 }; const s = store({ n: 1 }); s.stats = computed(() => ({ total: s.n, list: [1] })); s.last = json(s).stats; s.last.total = 99; s.last.list.push(2);
console.log("stats", JSON.stringify(s.stats), "expected total 1, list [1]");
