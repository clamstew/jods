import type { Link } from "./index";

/**
 * localStorage as a side to sync with: it keeps the data, and the changes that nobody else has heard of yet. So what was
 * changed offline still counts after the tab was closed. Tabs that use the same key follow each other.
 */
export function saved(key: string): Link {
  let hear: any, whole: any, read = "", size = 0; // read: what this tab knows of it. It has one line for each message
  const load = () => localStorage.getItem(key) || "";
  /** What other tabs wrote since then. All of it if one of them has written it anew */
  const unread = (now: string) => (now.startsWith(read) ? now.slice(read.length) : now);
  const tell = (lines: string) => lines.split("\n").forEach((data) => data && hear({ data }));
  const news = (): void => {
    const now = load(), lines = unread(now);
    read = now;
    tell(lines);
  };
  return {
    send(text) {
      const { hi = whole, ops } = JSON.parse(text), now = load(), lines = unread(now);
      // The first message has everything, so it takes the place of what was there. The others are added
      localStorage.setItem(key, (read = (hi ? "" : now) + JSON.stringify({ ops }) + "\n"));
      if (hi) size = read.length;
      tell(lines);
      if (!hi && read.length > 4 * size + 1e5) {
        // It is long now, so everything is written anew: this asks for it
        whole = 1;
        hear({ data: '{"hi":1,"ops":[]}' });
        whole = 0;
      }
    },
    addEventListener(type, fn) {
      if (type === "message") {
        hear = fn;
        news();
        addEventListener("storage", news);
      }
    },
    removeEventListener(type) {
      if (type === "message") removeEventListener("storage", news);
    },
  };
}
