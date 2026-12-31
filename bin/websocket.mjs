// The server side of a WebSocket, only for messages of text (RFC 6455). Node has none, and `npx jods` should not need another package
import { createHash } from "node:crypto";

/**
 * Answers a page that wants a WebSocket, and gives back what `serve()` needs: send(), close(), bufferedAmount, and the events `message` and `close`.
 * most: a page that sends a longer message is no page of ours.
 */
export const accept = (tcp, key, most = 1e8) => {
  const socket = Object.assign(new EventTarget(), { readyState: 1 }), say = (type, more) => socket.dispatchEvent(Object.assign(new Event(type), more));
  const frame = (kind, body) => {
    if (socket.readyState > 1) return;
    const n = body.length, front = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
    front[0] = 128 | kind;
    front[1] = n < 126 ? n : n < 65536 ? 126 : 127;
    if (front.length === 4) front.writeUInt16BE(n, 2);
    if (front.length === 10) front.writeBigUInt64BE(BigInt(n), 2);
    tcp.write(Buffer.concat([front, body]));
  };
  const gone = () => {
    if (socket.readyState === 3) return;
    socket.readyState = 3;
    say("close");
  };
  const cut = () => {
    tcp.destroy();
    gone();
    return false;
  };
  socket.send = (text) => frame(1, Buffer.from(text));
  // What is still on its way. serve() waits with a page that reads slowly
  Object.defineProperty(socket, "bufferedAmount", { get: () => tcp.writableLength });
  socket.close = () => {
    frame(8, Buffer.alloc(0));
    socket.readyState = Math.max(socket.readyState, 2);
    tcp.end();
  };

  // What has arrived and was not read yet, and how much of it the next frame needs. A message can come in several frames, a frame in several pieces
  let pieces = [], have = 0, need = 2, parts = [], long = 0;
  /** Reads one frame. False: it is not all here yet, or there will be no more. */
  const next = () => {
    if (have < need || socket.readyState > 1) return false;
    const all = pieces.length > 1 ? Buffer.concat(pieces) : pieces[0], kind = all[0] & 15, short = all[1] & 127, from = short < 126 ? 2 : short === 126 ? 4 : 10;
    pieces = [all];
    // A browser hides each frame behind a mask
    if (!(all[1] & 128)) return cut();
    if (have < (need = from + 4)) return false;
    const n = short < 126 ? short : short === 126 ? all.readUInt16BE(2) : Number(all.readBigUInt64BE(2));
    if (long + n > most) return cut();
    if (have < (need = from + 4 + n)) return false;
    const mask = all.subarray(from, from + 4), body = Buffer.from(all.subarray(from + 4, need));
    for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
    pieces = [all.subarray(need)];
    have -= need;
    need = 2;
    if (kind === 8) socket.close();
    if (kind === 9) frame(10, body);
    if (kind > 2) return true;
    parts.push(body);
    long += n;
    if (all[0] & 128) {
      const data = Buffer.concat(parts).toString();
      [parts, long] = [[], 0];
      say("message", { data });
    }
    return true;
  };
  tcp.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1")
      .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
      .digest("base64")}\r\n\r\n`,
  );
  tcp.on("data", (piece) => {
    pieces.push(piece);
    have += piece.length;
    while (next());
  });
  tcp.on("error", gone).on("close", gone);
  return socket;
};
