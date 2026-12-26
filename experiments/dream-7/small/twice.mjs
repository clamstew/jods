const { store, onUpdate, computed } = await import(process.argv[2] + "/dist/index.js");
const list = store({ items: [{ done: false }] }), other = store({ z: 0 });
const text = computed(() => JSON.stringify(list));
const show = () => onUpdate(other, () => void text()); // a part of the page that comes and goes, and shows the text
show()(); // it was here once
let calls = 0;
onUpdate(list, () => { calls++; void list.items; }); // this one stays
show()(); // it is here again, and goes
calls = 0;
list.items[0].done = true;
console.log(process.argv[2].split("/").slice(-2).join("/"), "calls:", calls, calls ? "right" : "MISSED");
