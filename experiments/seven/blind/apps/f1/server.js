import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import apply from './public/apply.js';

const file = path.join(process.env.DATA || import.meta.dirname, 'state.json');
// v: version of the list, items: tasks in order of arrival, seen: last change number taken from each page
const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { v: 0, items: {}, seen: {} };

const server = express()
  .use(express.static(path.join(import.meta.dirname, 'public')))
  .listen(process.env.PORT || 3000);
const wss = new WebSocketServer({ server });
const broadcast = (message) => wss.clients.forEach((ws) => ws.send(message));

wss.on('connection', (ws) => {
  ws.send(JSON.stringify(state));
  ws.on('message', (data) => {
    for (const op of JSON.parse(data)) {
      if (op.seq <= state.seen[op.client]) continue; // sent again after a lost connection
      apply(state.items, op);
      state.seen[op.client] = op.seq;
      state.v++;
    }
    // Saved before anyone hears of it; the rename leaves no half-written file if the process is killed.
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
    broadcast(JSON.stringify(state));
  });
});

// Heartbeat: lets a page notice a connection that died without being closed.
setInterval(() => broadcast(''), 2000);
