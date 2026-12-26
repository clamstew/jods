import { page } from "jods";

type Item = { id: string; name: string; packed: boolean; note: string };

const list: { items: Item[] } = JSON.parse(document.getElementById("state")!.textContent!);
const draft = { name: "" };
const left = () => list.items.filter((item) => !item.packed).length;

function add() {
  const name = draft.name.trim();
  if (name) list.items.push({ id: crypto.randomUUID(), name, packed: false, note: "" });
  draft.name = "";
}

const remove = (item: Item) => list.items.splice(list.items.indexOf(item), 1);

page({ list, draft, left, add, remove });
Object.assign(window, { list, draft });
