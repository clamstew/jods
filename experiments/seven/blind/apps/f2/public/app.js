// localStorage holds the server's last state ("items") and one "op:…" entry for each
// operation the server has not confirmed yet. sessionStorage holds this tab's undo history.
import apply from './apply.js';

const $ = (selector) => document.querySelector(selector);
const random = () => Math.random().toString(36).slice(2, 10);
const me = (sessionStorage.tab ||= random());
const steps = JSON.parse(sessionStorage.steps || '{"undo":[],"redo":[]}');
const rows = new Map(); // item id -> <li>
let typing = null; // id of the item whose last undo step still grows
let count = 0;
let socket;

const pending = () =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith('op:'))
    .sort()
    .map((key) => JSON.parse(localStorage[key]));

// What the user sees: the server's state plus what it has not confirmed.
function view() {
  const items = JSON.parse(localStorage.items || '{}');
  pending().forEach((op) => apply(items, op));
  return items;
}

const send = (ops) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(ops));

function change(item, set) {
  const id = `${Date.now()}-${String(count++).padStart(6, '0')}-${random()}`;
  const op = { id, item, set, by: me };
  localStorage[`op:${id}`] = JSON.stringify(op);
  send([op]);
}

// Something this user did, as opposed to an undo or redo of it.
function act(item, key, from, to, set = { [key]: to }) {
  steps.undo.push({ item, key, from, to });
  steps.redo = [];
  typing = null;
  change(item, set);
  render();
}

// A step can only be taken back or redone while its result is still this user's own.
const possible = (items, { item, key, from, to }, back) =>
  items[item]?.[key] === (back ? to : from) && items[item].by[key] === me;

// Redo steps were written by the undo before them, so the same rule holds for both.
function travel(back) {
  const [source, target] = back ? [steps.undo, steps.redo] : [steps.redo, steps.undo];
  const items = view();
  let step;
  while ((step = source.pop())) {
    if (!possible(items, step, back)) continue; // someone else changed it since
    target.push(step);
    change(step.item, { [step.key]: back ? step.from : step.to });
    break;
  }
  typing = null;
  render();
}

function type(item, text) {
  const items = view();
  const last = steps.undo.at(-1);
  if (typing === item && last && possible(items, last, true)) {
    last.to = text;
    steps.redo = [];
    if (last.from === text) {
      steps.undo.pop();
      typing = null;
    }
    change(item, { text });
    render();
  } else {
    act(item, 'text', items[item].text, text);
    typing = item;
  }
}

function createRow(id) {
  const row = document.createElement('li');
  row.innerHTML = '<input type="checkbox"> <input type="text"> <button class="remove">Remove</button>';
  const [done, text, remove] = row.children;
  done.onchange = () => act(id, 'done', !done.checked, done.checked);
  text.oninput = () => type(id, text.value);
  text.onblur = () => (typing = null);
  text.onkeydown = (event) => {
    if (event.key === 'Enter') typing = null;
  };
  remove.onclick = () => act(id, 'removed', false, true);
  return row;
}

// Updates the rows in place, so that focus and cursor stay where they are.
function render() {
  const items = view();
  const shown = Object.keys(items).filter((id) => !items[id].removed);
  for (const [id, row] of rows) {
    if (shown.includes(id)) continue;
    rows.delete(id);
    row.remove();
  }
  let next = $('#list').firstChild;
  for (const id of shown) {
    if (!rows.has(id)) rows.set(id, createRow(id));
    const row = rows.get(id);
    if (row === next) next = next.nextSibling;
    else $('#list').insertBefore(row, next);

    const [done, text] = row.children;
    done.checked = items[id].done;
    if (text.value !== items[id].text) {
      const { selectionStart, selectionEnd } = text;
      text.value = items[id].text;
      if (text === document.activeElement) text.setSelectionRange(selectionStart, selectionEnd);
    }
  }
  $('#undo').disabled = !steps.undo.some((step) => possible(items, step, true));
  $('#redo').disabled = !steps.redo.some((step) => possible(items, step, false));
  sessionStorage.steps = JSON.stringify(steps);
}

function connect() {
  socket = new WebSocket(location.origin.replace(/^http/, 'ws'));
  const giveUp = setTimeout(() => socket.close(), 5000);
  socket.onopen = () => {
    clearTimeout(giveUp);
    $('#status').textContent = 'online';
    send(pending());
  };
  socket.onmessage = ({ data }) => {
    const { items, ack } = JSON.parse(data);
    localStorage.items = JSON.stringify(items);
    ack.forEach((id) => localStorage.removeItem(`op:${id}`));
    render();
  };
  socket.onclose = () => {
    clearTimeout(giveUp);
    $('#status').textContent = 'offline';
    setTimeout(connect, 1000);
  };
}

$('#new').onkeydown = (event) => {
  const text = event.target.value.trim();
  if (event.key !== 'Enter' || event.isComposing || !text) return;
  event.target.value = '';
  // Undoing an addition removes the item, so the step is about "removed".
  act(`item-${random()}`, 'removed', true, false, { text, done: false, removed: false });
};
$('#undo').onclick = () => travel(true);
$('#redo').onclick = () => travel(false);
onstorage = render; // another tab of this browser changed something

render();
connect();
