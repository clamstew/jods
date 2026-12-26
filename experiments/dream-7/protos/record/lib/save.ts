import { type Message, logOf, type Reader } from "./log";

const hash = (text: string) => {
  let sum = 7;
  for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) | 0;
  return sum + " ";
};

/**
 * Keeps a state in localStorage, and in step with other tabs. Each turn adds a small piece under a key of its own,
 * and no piece is ever changed. After 100 pieces, one new piece with everything takes the place of those it has in it.
 * So two tabs cannot write over each other, and a piece that is damaged stays there, and is left alone.
 */
export function save(state: object, name: string): void {
  const log = logOf(state);
  const start = name + "|";
  const pieces = new Set<string>(); // what this tab knows of the storage
  let all = ""; // the piece with everything
  let waiting: Message[] = [];

  const load = () => {
    const messages: Message[] = [];
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(start) || pieces.has(key)) continue;
        const text = localStorage[key];
        const json = text.slice(text.indexOf(" ") + 1);
        if (text != hash(json) + json) {
          log.gap = true;
          console.warn(`save: ${key} in localStorage is damaged. It stays there, and is not used.`);
          continue;
        }
        pieces.add(key);
        if (key.endsWith("+")) all = key;
        messages.push(...JSON.parse(json));
      }
    } catch {
      // The storage is blocked: the page works without it.
    }
    if (!messages.length) return;
    log.flush();
    log.merge(messages.flatMap((message) => message[0]));
    for (const message of messages) log.saw(message[1]);
    for (const message of messages) for (const reader of log.readers) if (reader != write) reader(message);
  };

  const put = (messages: Message[], end = "") => {
    const json = JSON.stringify(messages);
    const key = start + log.tick() + end;
    localStorage.setItem(key, hash(json) + json);
    pieces.add(key);
    return key;
  };

  const write: Reader = (message) => {
    waiting.push(message);
    try {
      const lost = !(all in localStorage); // the first time, or somebody emptied the storage
      if (!lost) {
        put(waiting);
        waiting = [];
        if (pieces.size < 100) return;
      }
      const old = [...pieces];
      all = put([log.since()], "+");
      waiting = [];
      for (const key of old) {
        localStorage.removeItem(key);
        pieces.delete(key);
      }
    } catch {
      // Full or blocked. It waits, and comes with the next change.
    }
  };

  load();
  log.readers.add(write);
  addEventListener("storage", ({ key, newValue }) => {
    if (newValue == null) pieces.delete(key!);
    else if (key!.startsWith(start)) load();
  });
  addEventListener("pageshow", load); // after the Back button
}
