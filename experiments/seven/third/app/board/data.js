// The shared data, what only this page needs, and every change with a name.
import { computed, store } from "jods";
import { history } from "jods/history";
import { persist, sync } from "jods/live";

export const LABELS = ["bug", "idea", "urgent", "later", "design"];

// Everybody has this. boards[].cards is one list with a field `column` (rule 3 of "Save and share")
export const plan = store({ boards: [], members: [] });
export const mine = history(plan);
export const device = persist(plan, "plan");
export const server = sync(plan, "/live");

// Only this page: not shared, not saved with the rest
export const view = store({ boardId: null, cardId: null, search: "", assignee: "", label: "", people: false, dragged: null });

export const board = computed(() => plan.boards.find(b => b.id === view.boardId) ?? plan.boards[0]);
export const openCard = computed(() => board()?.cards.find(c => c.id === view.cardId));
export const nameOf = id => plan.members.find(m => m.id === id)?.name ?? "";
const filtered = () => view.search || view.assignee || view.label;
const id = () => crypto.randomUUID();
const byId = (list, x) => list.findIndex(row => row.id === x);

// Two people can delete a column and add a card to it at the same time: then the card shows in the first one
export const columnOf = (b, card) => (b.columns.some(c => c.id === card.column) ? card.column : b.columns[0]?.id);
export const cardsIn = (b, columnId) => b.cards.filter(card => columnOf(b, card) === columnId);
export function matches(card) {
  const text = view.search.trim().toLowerCase();
  if (text && !`${card.title} ${card.notes} ${card.checklist.map(i => i.text).join(" ")}`.toLowerCase().includes(text)) return false;
  if (view.assignee && card.assignee !== view.assignee) return false;
  return !view.label || card.labels.includes(view.label);
}
export const isFiltered = computed(() => Boolean(filtered()));

// Boards
export function addBoard(name) {
  const columns = ["To do", "Doing", "Done"].map(name => ({ id: id(), name }));
  const b = { id: id(), name, columns, cards: [] };
  plan.boards.push(b);
  view.boardId = b.id;
}
export function removeBoard(b) {
  plan.boards.splice(byId(plan.boards, b.id), 1);
}

// Columns
export const addColumn = (b, name) => b.columns.push({ id: id(), name });
export function removeColumn(b, column) {
  const rest = b.columns.find(c => c.id !== column.id);
  if (!rest) return;
  for (const card of cardsIn(b, column.id)) card.column = rest.id;
  b.columns.splice(byId(b.columns, column.id), 1);
}
export function moveRow(list, rowId, by) {
  const from = byId(list, rowId);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return;
  const [row] = list.splice(from, 1);
  list.splice(to, 0, row);
}

// Cards
export function addCard(b, columnId, title) {
  b.cards.push({ id: id(), column: columnId, title, notes: "", due: "", assignee: "", labels: [], checklist: [] });
}
export function removeCard(b, card) {
  b.cards.splice(byId(b.cards, card.id), 1);
}
export function moveCard(b, cardId, columnId, beforeId = null) {
  const from = byId(b.cards, cardId);
  if (from < 0 || cardId === beforeId) return;
  const [card] = b.cards.splice(from, 1);
  card.column = columnId;
  const to = beforeId ? byId(b.cards, beforeId) : -1;
  b.cards.splice(to < 0 ? b.cards.length : to, 0, card);
}
export function moveByKey(b, card, key) {
  const here = columnOf(b, card);
  const cards = cardsIn(b, here).filter(matches);
  const at = byId(cards, card.id);
  if (key === "ArrowUp" && at > 0) moveCard(b, card.id, here, cards[at - 1].id);
  if (key === "ArrowDown" && at < cards.length - 1) moveCard(b, card.id, here, cards[at + 2]?.id);
  const column = byId(b.columns, here) + { ArrowLeft: -1, ArrowRight: 1 }[key];
  if (b.columns[column]) card.column = b.columns[column].id;
}
export function toggleLabel(card, label) {
  const at = card.labels.indexOf(label);
  if (at < 0) card.labels.push(label);
  else card.labels.splice(at, 1);
}

// Checklist
export const addItem = (card, text) => card.checklist.push({ id: id(), text, done: false });
export const removeItem = (card, item) => card.checklist.splice(byId(card.checklist, item.id), 1);

// Members
export const addMember = name => plan.members.push({ id: id(), name });
export function removeMember(member) {
  for (const b of plan.boards) for (const card of b.cards) if (card.assignee === member.id) card.assignee = "";
  plan.members.splice(byId(plan.members, member.id), 1);
}
