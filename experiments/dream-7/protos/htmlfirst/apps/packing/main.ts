import { page } from "jods";
import { history } from "jods/history";
import { saved } from "jods/saved";

type Item = { id: string; name: string; packed: boolean };

const isItem = (item: any) =>
  typeof item?.id === "string" && typeof item.name === "string" && typeof item.packed === "boolean";

const list = saved("packing-list", { items: [] as Item[] }, (data) => data.items.every(isItem));
const steps = history(list);
const draft = { name: "" };
const left = () => list.items.filter((item) => !item.packed).length;

function add() {
  const name = draft.name.trim();
  if (name) list.items.push({ id: crypto.randomUUID(), name, packed: false });
  draft.name = "";
  document.getElementById("new-item")!.focus();
}

function remove(item: Item) {
  list.items.splice(list.items.indexOf(item), 1);
}

function move(item: Item, by: 1 | -1) {
  const from = list.items.indexOf(item);
  const to = from + by;
  if (to < 0 || to >= list.items.length) return;
  list.items.splice(from, 1);
  list.items.splice(to, 0, item);
}

page({ list, steps, draft, left, add, remove, move });
