import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import apply from './public/apply.js';

// The data is a log of operations, one JSON object per line.
const logFile = path.join(process.env.DATA || '.', 'ops.jsonl');
const items = {};
const seen = new Set(); // ids of applied operations: clients may send one twice

function take(op) {
  seen.add(op.id);
  apply(items, op);
}

if (fs.existsSync(logFile)) {
  const log = fs.readFileSync(logFile, 'utf8');
  const complete = log.slice(0, log.lastIndexOf('\n') + 1); // a kill can leave half a line
  if (complete !== log) fs.truncateSync(logFile, Buffer.byteLength(complete));
  complete.split('\n').filter(Boolean).forEach((line) => take(JSON.parse(line)));
}

const types = { '/index.html': 'text/html', '/app.js': 'text/javascript', '/apply.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const file = url === '/' ? '/index.html' : url;
  if (!Object.hasOwn(types, file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': `${types[file]}; charset=utf-8` });
  res.end(fs.readFileSync(path.join(import.meta.dirname, 'public', file)));
});

const sockets = new WebSocketServer({ server });
const message = (ack) => JSON.stringify({ items, ack });

sockets.on('connection', (socket) => {
  socket.on('error', () => socket.terminate());
  socket.on('message', (data) => {
    const ops = JSON.parse(data);
    for (const op of ops) {
      if (seen.has(op.id)) continue;
      fs.appendFileSync(logFile, JSON.stringify(op) + '\n'); // stored before it is acknowledged
      take(op);
    }
    const update = message(ops.map((op) => op.id));
    sockets.clients.forEach((client) => client.send(update));
  });
  socket.send(message([]));
});

server.listen(process.env.PORT || 3000);
