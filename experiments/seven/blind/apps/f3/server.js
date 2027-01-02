import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';

const file = path.join(process.env.DATA || import.meta.dirname, 'tasks.bin');
const doc = new Y.Doc();
if (fs.existsSync(file)) Y.applyUpdate(doc, fs.readFileSync(file));

const app = express().use(express.static(path.join(import.meta.dirname, 'public')));
const server = app.listen(process.env.PORT || 3000);
const wss = new WebSocketServer({ server });

doc.on('update', (update, sender) => {
  // Write, then rename: a kill in the middle cannot leave half a file.
  fs.writeFileSync(file + '.tmp', Y.encodeStateAsUpdate(doc));
  fs.renameSync(file + '.tmp', file);
  for (const ws of wss.clients) if (ws !== sender) ws.send(update);
});

wss.on('connection', (ws) => {
  ws.on('error', console.error);
  ws.on('message', (data, isBinary) => {
    if (!isBinary) return ws.send('pong');
    try {
      Y.applyUpdate(doc, data, ws);
    } catch (error) {
      console.error(error);
      ws.close();
    }
  });
  ws.send(Y.encodeStateAsUpdate(doc));
});
