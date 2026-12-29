import { afterEach, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { sync } from "../../test/withFilter";

// The examples in docs/docs/sync/framework-integration.md.
const until = (check: () => void) => vi.waitFor(check, { timeout: 2000 });
const ports: MessagePort[] = [];
afterEach(() => ports.splice(0).forEach((p) => p.close()));

it("syncs through a message port, like the shared worker example", async () => {
  const { port1, port2 } = new MessageChannel();
  ports.push(port1, port2);
  const connect = (port: MessagePort, board: any) => {
    port.start();
    return sync(
      {
        send: (message) => port.postMessage(message),
        addEventListener: (type, fn) => port.addEventListener(type, fn),
        removeEventListener: (type, fn) => port.removeEventListener(type, fn),
      },
      board,
      { throttleMs: 0, allowKeys: ["tasks", "title"] }
    );
  };
  const a = store({ tasks: [] as { id: number }[], title: "Acorns", draft: "" });
  const b = store({ tasks: [] as { id: number }[], title: "Acorns", draft: "" });
  const stops = [connect(port1, a), connect(port2, b)];
  a.draft = "private";
  a.tasks.push({ id: 1 });
  await until(() => expect(b.tasks.length).toBe(1));
  b.title = "Oaks";
  await until(() => expect(a.title).toBe("Oaks"));
  expect(b.draft).toBe("");
  stops.forEach((stop) => stop());
});

it("sends waiting changes when the socket opens again, and reports the status", () => {
  const handlers: Record<string, () => void> = {};
  const socket = {
    readyState: 1,
    send: vi.fn(),
    addEventListener: (type: string, fn: any) => void (handlers[type] = fn),
    removeEventListener: () => {},
  };
  const connection = store({ status: "disconnected" });
  const board = store({ title: "Acorns" });
  const stop = sync(socket, board, {
    throttleMs: 0,
    onConnectionStatusChange: (status) => void (connection.status = status),
  });
  flush();
  expect(connection.status).toBe("connected");
  socket.readyState = 3;
  handlers.close();
  flush();
  expect(connection.status).not.toBe("connected");
  board.title = "Oaks";
  flush();
  expect(socket.send).not.toHaveBeenCalled();
  socket.readyState = 1;
  handlers.open();
  flush();
  expect(socket.send).toHaveBeenCalledTimes(1);
  expect(connection.status).toBe("connected");
  stop();
});
