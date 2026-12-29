import * as Y from 'yjs';
import { fromBase64, toBase64 } from 'lib0/buffer';

const $ = (id) => document.getElementById(id);
const doc = new Y.Doc();
const tasks = doc.getArray('tasks'); // of Y.Map { text: Y.Text, done: boolean }

// Local copy. localStorage is synchronous, so a reload right after a change loses nothing.
const stored = localStorage.getItem('tasks');
if (stored) Y.applyUpdate(doc, fromBase64(stored), 'stored');

// Connection. On (re)connect both sides send everything they have; Yjs merges it.
let socket;
let pinged = 0; // time of the unanswered ping, or 0

function connect() {
  const ws = new WebSocket(location.origin.replace(/^http/, 'ws'));
  socket = ws;
  pinged = Date.now(); // also limits how long connecting may take
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => ws.send(Y.encodeStateAsUpdate(doc));
  ws.onmessage = ({ data }) => {
    pinged = 0;
    if (typeof data === 'string') return;
    $('status').textContent = 'online';
    Y.applyUpdate(doc, new Uint8Array(data), 'server');
  };
  ws.onclose = disconnected;
}

function disconnected() {
  socket.onopen = socket.onmessage = socket.onclose = null;
  socket.close();
  $('status').textContent = 'offline';
  setTimeout(connect, 1000);
}

// A server that hangs or a dead network does not close the socket by itself.
setInterval(() => {
  if (!socket.onclose) return;
  if (pinged) {
    if (Date.now() - pinged > 8000) disconnected();
  } else if (socket.readyState === WebSocket.OPEN) {
    pinged = Date.now();
    socket.send('ping');
  }
}, 3000);

doc.on('update', (update, origin) => {
  // Merged with what is there, as another tab may have written in the meantime.
  const old = localStorage.getItem('tasks');
  const state = Y.encodeStateAsUpdate(doc);
  localStorage.setItem('tasks', toBase64(old ? Y.mergeUpdates([fromBase64(old), state]) : state));
  if (origin !== 'server' && socket?.readyState === WebSocket.OPEN) socket.send(update);
});

// Undo covers only transactions with the origin 'me'.
const history = new Y.UndoManager(tasks, { trackedOrigins: new Set(['me']), captureTimeout: 2000 });
let typingIn = null;

// Each call is one undo step, except repeated typing in the same field.
function change(fn, field = null) {
  if (!field || field !== typingIn) history.stopCapturing();
  typingIn = field;
  doc.transact(fn, 'me');
}

function travel(direction) {
  history.stopCapturing();
  typingIn = null;
  history[direction]();
  showButtons();
}

function showButtons() {
  $('undo').disabled = !history.canUndo();
  $('redo').disabled = !history.canRedo();
}
history.on('stack-item-added', showButtons);
history.on('stack-item-popped', showButtons);
$('undo').onclick = () => travel('undo');
$('redo').onclick = () => travel('redo');

// The browser's own undo in a task field would also take back what others typed.
addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (e.target.id === 'new' || !(e.ctrlKey || e.metaKey) || (key !== 'z' && key !== 'y')) return;
  e.preventDefault();
  travel(key === 'y' || e.shiftKey ? 'redo' : 'undo');
});

$('new').onkeydown = (e) => {
  const text = e.target.value.trim();
  if (e.key !== 'Enter' || e.isComposing || !text) return;
  change(() => tasks.push([new Y.Map([['text', new Y.Text(text)], ['done', false]])]));
  e.target.value = '';
};

// Replaces only the part that was typed, so that concurrent edits of one text merge.
function edit(ytext, value, caret) {
  const old = ytext.toString();
  // What is before the cursor bounds the start; that places repeated letters right.
  let start = 0;
  while (start < Math.min(caret, old.length) && old[start] === value[start]) start++;
  let end = 0;
  while (end < Math.min(old.length, value.length) - start && old.at(-1 - end) === value.at(-1 - end)) end++;
  // Never cut an emoji (a surrogate pair) in two.
  if (/[\uD800-\uDBFF]/.test(old[start - 1])) start--;
  if (/[\uDC00-\uDFFF]/.test(old[old.length - end])) end--;
  ytext.delete(start, old.length - end - start);
  ytext.insert(start, value.slice(start, value.length - end));
}

// Where a cursor position ends up after a change made elsewhere.
function moved(position, delta) {
  let at = 0;
  for (const op of delta) {
    if (op.retain) at += op.retain;
    else if (at >= position) break;
    else if (op.insert) {
      at += op.insert.length;
      position += op.insert.length;
    } else position -= Math.min(op.delete, position - at);
  }
  return position;
}

const rows = new Map(); // Y.Map -> <li>

function createRow(task) {
  const li = document.createElement('li');
  li.innerHTML = '<input type="checkbox" autocomplete="off"> <input type="text" autocomplete="off"> <button class="remove">Remove</button>';
  const [box, field, remove] = li.children;
  const ytext = task.get('text');
  field.value = ytext.toString();
  box.onchange = () => change(() => task.set('done', box.checked));
  field.oninput = () => change(() => edit(ytext, field.value, field.selectionEnd), field);
  field.onblur = () => (typingIn = null);
  remove.onclick = () => change(() => tasks.delete(tasks.toArray().indexOf(task)));
  ytext.observe(({ delta }) => {
    const value = ytext.toString();
    if (field.value === value) return; // typed here
    const { selectionStart, selectionEnd, selectionDirection } = field;
    field.value = value;
    if (document.activeElement === field) {
      field.setSelectionRange(moved(selectionStart, delta), moved(selectionEnd, delta), selectionDirection);
    }
  });
  return li;
}

// Rows that stay are never moved, so they keep focus and cursor.
function render() {
  const current = new Set(tasks);
  for (const [task, li] of rows) {
    if (current.has(task)) continue;
    li.remove();
    rows.delete(task);
  }
  tasks.forEach((task, i) => {
    if (!rows.has(task)) rows.set(task, createRow(task));
    const li = rows.get(task);
    if ($('list').children[i] !== li) $('list').insertBefore(li, $('list').children[i] ?? null);
    li.firstChild.checked = task.get('done');
  });
}

tasks.observeDeep(render);
render();
connect();
