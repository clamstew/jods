// localStorage holds the last list from the server ("state") and one entry per change the server
// has not confirmed yet ("op:..."). What is shown is always the first with the second on top.
import apply from './apply.js';

const $ = (selector) => document.querySelector(selector);
const client = Math.random().toString(36).slice(2); // new on every page load
const saved = () => JSON.parse(localStorage.getItem('state')) || { v: 0, items: {}, seen: {} };
const pendingKeys = () => Object.keys(localStorage).filter((key) => key.startsWith('op:')).sort();
const pending = () => pendingKeys().map((key) => JSON.parse(localStorage.getItem(key)));

function view() {
  const { items } = saved();
  pending().forEach((op) => apply(items, op));
  return items;
}

// ---- connection ----
let socket, watchdog;

function connect() {
  socket = new WebSocket(location.origin.replace(/^http/, 'ws'));
  alive();
  socket.onopen = () => socket.send(JSON.stringify(pending()));
  socket.onclose = reconnect;
  socket.onmessage = ({ data }) => {
    alive();
    $('#status').textContent = 'online';
    if (!data) return; // heartbeat
    const state = JSON.parse(data);
    if (state.v >= saved().v) localStorage.setItem('state', data);
    for (const key of pendingKeys()) {
      const op = JSON.parse(localStorage.getItem(key));
      if (op && op.seq <= state.seen[op.client]) localStorage.removeItem(key);
    }
    render();
  };
}

function alive() {
  clearTimeout(watchdog);
  watchdog = setTimeout(reconnect, 6000);
}

function reconnect() {
  clearTimeout(watchdog);
  socket.onopen = socket.onmessage = socket.onclose = null;
  socket.close();
  $('#status').textContent = 'offline';
  setTimeout(connect, 1000);
}

// ---- changes, undo, redo ----
let seq = 0;
let typing; // the undo step that further typing in the same field still belongs to
// sessionStorage: this tab's own steps, kept over a reload
const history = JSON.parse(sessionStorage.getItem('history')) || { undo: [], redo: [] };

function send(change) {
  seq = Math.max(Date.now(), seq + 1); // rising, and it sorts changes by time
  const op = { client, seq, ...change };
  localStorage.setItem(`op:${seq}:${client}`, JSON.stringify(op));
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify([op]));
}

function record(step) {
  history.undo.push(step);
  history.redo = [];
}

function set(id, field, value) {
  record({ id, field, before: view()[id][field], after: value });
  send({ id, field, value });
  render();
}

function add(text) {
  const id = `t-${client}-${Date.now()}`;
  record({ id, field: 'removed', before: true, after: false });
  send({ id, field: 'text', value: text });
  render();
}

function type(id, value) {
  const current = view()[id].text;
  if (typing && typing === history.undo.at(-1) && typing.id === id && typing.after === current) {
    typing.after = value;
    history.redo = [];
  } else {
    record((typing = { id, field: 'text', before: current, after: value }));
  }
  send({ id, field: 'text', value });
  render();
}

// A step can be taken back (or redone) only while the field still is as this person left it.
function possible(items, step, direction) {
  const item = items[step.id];
  const left = direction === 'undo' ? step.after : step.before;
  return item?.[step.field] === left && (step.field === 'removed' || !item.removed);
}

function travel(from, to) {
  const items = view();
  let step;
  while ((step = history[from].pop())) {
    if (!possible(items, step, from)) continue;
    const [expect, value] = from === 'undo' ? [step.after, step.before] : [step.before, step.after];
    send({ id: step.id, field: step.field, value, expect });
    history[to].push(step);
    break;
  }
  typing = null;
  render();
}

// ---- page ----
const rows = new Map(); // task id -> <li>

function createRow(id) {
  const li = document.createElement('li');
  li.innerHTML = '<input type="checkbox"> <input type="text"> <button class="remove">Remove</button>';
  const [done, text, remove] = li.children;
  done.onchange = () => set(id, 'done', done.checked);
  text.oninput = () => type(id, text.value);
  text.onchange = () => (typing = null); // Enter or leaving the field ends the step
  remove.onclick = () => set(id, 'removed', true);
  return li;
}

// Keeps the cursor behind the same characters when someone else changes the text being edited.
function setText(input, value) {
  const old = input.value;
  if (old === value) return;
  const focused = input === document.activeElement;
  let { selectionStart: start, selectionEnd: end } = input;
  let same = 0;
  while (same < old.length && old[same] === value[same]) same++;
  const move = (pos) => (pos > same ? Math.max(same, pos + value.length - old.length) : pos);
  input.value = value;
  if (focused) input.setSelectionRange(move(start), move(end));
}

function render() {
  const items = view();
  const ids = Object.keys(items).filter((id) => !items[id].removed);
  for (const [id, li] of rows) {
    if (ids.includes(id)) continue;
    li.remove();
    rows.delete(id);
  }
  // Put rows in order from the end. The row with the focus never moves (that would drop the focus).
  const focused = document.activeElement.closest('li');
  let next = null;
  for (const id of ids.reverse()) {
    if (!rows.has(id)) rows.set(id, createRow(id));
    const li = rows.get(id);
    const [done, text] = li.children;
    done.checked = items[id].done;
    setText(text, items[id].text);
    if (li !== focused && (!li.isConnected || li.nextSibling !== next)) $('#list').insertBefore(li, next);
    next = li;
  }
  for (const direction of ['undo', 'redo']) {
    $(`#${direction}`).disabled = !history[direction].some((step) => possible(items, step, direction));
  }
  sessionStorage.setItem('history', JSON.stringify(history));
}

$('#new').onkeydown = (event) => {
  if (event.key !== 'Enter' || event.isComposing || !event.target.value.trim()) return;
  add(event.target.value);
  event.target.value = '';
};
$('#undo').onclick = () => travel('undo', 'redo');
$('#redo').onclick = () => travel('redo', 'undo');
window.onstorage = render; // another tab of this browser changed something

connect();
render();
