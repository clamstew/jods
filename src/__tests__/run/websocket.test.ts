import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import * as script from "../../../bin/websocket.mjs";

const accept: any = script.accept; // it has no types

/** A connection that is only in memory. `out` is what the server wrote after its answer to the page. */
const connect = (most?: number) => {
  const tcp: any = Object.assign(new EventEmitter(), { out: [] as Buffer[], open: true, write: (bytes: any) => tcp.out.push(Buffer.from(bytes)), end: () => (tcp.open = false), destroy: () => (tcp.open = false) });
  const socket = accept(tcp, "dGhlIHNhbXBsZSBub25jZQ==", most), heard: string[] = [], hello = tcp.out.splice(0).join("");
  let closed = 0;
  socket.addEventListener("message", (event: any) => heard.push(event.data));
  socket.addEventListener("close", () => closed++);
  return { tcp, socket, heard, hello, closed: () => closed };
};
/** A frame as a browser sends it. */
const frame = (kind: number, body: Buffer, last = true, masked = true) => {
  const n = body.length, front = n < 126 ? [n] : n < 65536 ? [126, n >> 8, n & 255] : [127, 0, 0, 0, 0, ...[24, 16, 8, 0].map((by) => (n >>> by) & 255)], mask = [7, 200, 31, 99];
  front[0] |= masked ? 128 : 0;
  return Buffer.concat([Buffer.from([(last ? 128 : 0) | kind, ...front, ...(masked ? mask : [])]), masked ? body.map((byte, i) => byte ^ mask[i & 3]) : body]);
};
/** What the server has sent. */
const read = (bytes: Buffer) => {
  const found: [number, string][] = [];
  while (bytes.length) {
    const short = bytes[1], from = short < 126 ? 2 : short === 126 ? 4 : 10, n = short < 126 ? short : short === 126 ? bytes.readUInt16BE(2) : Number(bytes.readBigUInt64BE(2));
    found.push([bytes[0] & 15, bytes.subarray(from, from + n).toString()]);
    bytes = bytes.subarray(from + n);
  }
  return found;
};

describe("the WebSocket of `npx jods`", () => {
  it("answers as the standard says", () => {
    expect(connect().hello).toContain("Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=\r\n"); // the example of RFC 6455
  });

  it.each([0, 1, 125, 126, 127, 65535, 65536, 200_000])("reads and sends a message with %i letters", (n) => {
    const { tcp, socket, heard } = connect(), text = "x".repeat(n);
    tcp.emit("data", frame(1, Buffer.from(text)));
    socket.send(text);
    expect(heard).toEqual([text]);
    expect(read(Buffer.concat(tcp.out))).toEqual([[1, text]]);
  });

  it("puts messages together again, however they are cut", () => {
    let seed = 5;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const { tcp, heard } = connect(), want: string[] = [], pings: string[] = [], bytes: Buffer[] = [];
      for (let i = random(6); i >= 0; i--) {
        const text = "aé€😀".repeat([0, 1, 20, 40, 7000][random(5)]) + i, body = Buffer.from(text), cuts = Array.from({ length: random(4) }, () => random(body.length + 1)).sort((a, b) => a - b);
        [0, ...cuts].forEach((from, k) => {
          if (!random(3)) {
            pings.push(`ping ${i} ${k}`);
            bytes.push(frame(9, Buffer.from(pings.at(-1)!)));
          }
          bytes.push(frame(k ? 0 : 1, body.subarray(from, cuts[k] ?? body.length), k === cuts.length));
        });
        want.push(text);
      }
      for (let all = Buffer.concat(bytes); all.length; ) {
        const n = 1 + random([3, 200, 9000, 1e6][random(4)]);
        tcp.emit("data", all.subarray(0, n));
        all = all.subarray(n);
      }
      expect(heard).toEqual(want);
      expect(read(Buffer.concat(tcp.out))).toEqual(pings.map((text) => [10, text]));
    }
  });

  it("closes when the page says so, and tells it once", () => {
    const { tcp, socket, closed } = connect();
    tcp.emit("data", Buffer.concat([frame(8, Buffer.alloc(0)), frame(1, Buffer.from("too late"))]));
    expect(read(Buffer.concat(tcp.out))).toEqual([[8, ""]]);
    expect(tcp.open).toBe(false);
    tcp.emit("close");
    tcp.emit("error", new Error("reset"));
    expect(closed()).toBe(1);
    socket.send("nobody is there");
    expect(tcp.out).toHaveLength(1);
  });

  it.each([
    ["a frame without a mask: no browser sends that", [frame(1, Buffer.from("a"), true, false)]],
    ["a message that is too long", [frame(1, Buffer.alloc(1001))]],
    ["many parts that are too long together", [frame(1, Buffer.alloc(600), false), frame(0, Buffer.alloc(600), false)]],
  ])("ends with %s", (_, frames) => {
    const { tcp, heard, closed } = connect(1000);
    frames.forEach((one) => tcp.emit("data", one));
    expect([tcp.open, heard, closed()]).toEqual([false, [], 1]);
  });
});
