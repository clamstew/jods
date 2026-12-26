import { later, logOf, type Message, type Reader, type Seen } from "./log";

/**
 * Keeps a state in step with others over anything that carries text, in any order, once or twice.
 * Call hello() whenever the line is there, or there again: both sides then send what the other one does not know.
 */
export function sync(state: object, send: (text: string) => void) {
  const log = logOf(state);
  const post = (message: Message | [Seen]) => {
    try {
      send(JSON.stringify(message));
    } catch {
      // No line. hello() sends it later.
    }
  };
  const reader: Reader = (message) => post(message);
  const hello = () => {
    log.flush();
    post([log.gap ? {} : log.seen]);
  };
  log.readers.add(reader);
  return {
    hello,
    receive(text: string) {
      const message: Message | [Seen] = JSON.parse(text);
      if (message.length > 1) {
        if (log.receive(message as Message, reader)) log.gap &&= !!Object.keys(message[2]!).length;
        else hello();
        return;
      }
      const [seen] = message as [Seen];
      log.flush();
      if (later(log.seen, seen)) post(log.since(seen));
      if (later(seen, log.seen)) hello();
    },
    stop: () => log.readers.delete(reader),
  };
}
