const { store, computed, onUpdate, json } = await import(process.argv[2] + "/dist/index.js");
const inner = store({ n: 0 }), outer = store({ inner }), other = store({ z: 0 }), copy = computed(() => json(inner)); let runs = 0;
onUpdate(outer, () => void outer.inner); inner.n++;
onUpdate(other, () => { runs++; copy(); if (other.z === 1) inner.n++; }); try { other.z++; } catch (e) { console.log(e.message); } console.log(process.argv[2].split("/").pop(), inner.n, runs);
