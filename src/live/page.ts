import { createStore, G } from "../core/store/engine";
import { time, type Op, type Recorder, type Side } from "./changes";
import type { Link, Stop } from "./index";
import { read, text } from "./message";

export const stop = (state: { open: boolean; waiting: number }, end: () => void): Stop =>
  Object.defineProperties(end, { open: { get: () => state.open }, waiting: { get: () => state.waiting } }) as Stop;

/** The other side is a server. */
export const page = (connect: () => Link, r: Recorder): Stop => {
  const state = createStore({ open: false, waiting: 0 });
  // flying: what the server was told, and did not answer yet. old: the oldest of it when we looked last
  // start: which start of the server this connection is about, as soon as it is open. slow: the last answer took so long that we ask again
  // looks: so often there was still no answer. long: so often there can be none, on a slow line
  let link: Link | undefined, flying: Op[][] = [], old: any, pause = 500, timer: any, start: string, slow = false, looks = 0, long = 1;
  const send = (ops: Op[]): void => {
    flying.push(ops);
    link!.send!(text({ ops }));
  };
  const count = () => void (state.waiting = r.wait.size);
  const side: Side = (ops, sure) => {
    if (state.open && !sure) send(ops);
    if (!sure) G.live?.sent(ops);
    count();
  };
  const lost = (): void => {
    const last = link;
    link = undefined;
    state.open = false;
    flying = [];
    clearTimeout(timer);
    timer = setTimeout(dial, pause * (0.5 + Math.random()));
    pause = Math.min(pause * 2, 5e3); // so at most 7.5 seconds after the server is back
    last?.close?.();
  };
  const dial = (): void => {
    clearTimeout(timer);
    const asked = Date.now(), own = (link = connect()), hello = () => own.send!(text({ hi: (start = r.root.o![1]), at: r.at }));
    flying = [[]];
    start = "";
    own.addEventListener("message", ({ data }) => {
      if (link !== own) return;
      const m = read(data);
      if (m.hi) {
        // The server looked at its clock at some time between our question and now. That can be long, if a phone slept or the network
        // is slow. Then ask once more, and after that only what is certain counts. Less than a minute is no wrong clock. So what we know of
        // it stays the same from one time to the next, and all tabs of a device agree
        const wrong = time(r) - m.now!, took = Math.max(0, Date.now() - asked); // 0: somebody has set the clock back meanwhile
        if ((slow = !slow && took > 6e4)) return lost();
        r.clock((r.ahead || 0) + (Math.abs(wrong) > took + 6e4 ? wrong : 0));
      }
      // The server started again, and another tab has told us already. What still comes from the start before does not count
      const first = m.ops![0], name = first && !first[2].length ? first[1] : start;
      if (r.root.o![1] !== start && r.root.o![1] !== name) return lost();
      start = name;
      const sent = (m.ok && flying.shift()) || [];
      // A refused write is named in out. Raising done here would hide an earlier allowed write that arrives later
      const no = (m.no || []).map((i) => sent[i]), fix = (m.fix || []).map(([i, n]) => (r.n.set(sent[i][1], sent[i][0]), (sent[i][0] = n), sent[i]));
      r.at = m.at!;
      r.c = Math.max(r.c, m.now!);
      r.y(no); // out before take(): whole() has to carry the refusal
      r.take([...sent.filter((op) => !no.includes(op)), ...m.ops!], side, true, [...no, ...fix]);
      if (no[0]) G.live?.refused(no, (path) => r.place(path)?.o);
      if (no[0] && r.wait.size) send([...r.wait]); // a pending loser can count again, and the server has not heard it
      if (m.hi) {
        pause = 500;
        state.open = true;
        if (r.wait.size) send([...r.wait]);
      }
      if (!flying[0]) long = 1;
      count();
    });
    own.addEventListener("close", () => link === own && lost());
    if (own.readyState) hello();
    else own.addEventListener("open", hello);
  };
  // A connection can be dead for minutes before anybody says so, for example in a tunnel. So ask now and then. But a long list also needs
  // its time on a slow line, and so does a long text of ours: when an open connection gives no answer, the next one gets twice the time
  const beat = setInterval(() => {
    if (flying[0] && flying[0] === old) {
      if (start && ++looks < long) return;
      if (start) long *= 2;
      return lost();
    }
    looks = 0;
    if (state.open && !flying[0]) send([]);
    old = flying[0];
  }, 15e3);
  const online = () => state.open || (link && lost(), dial());
  globalThis.addEventListener?.("online", online);
  dial();
  r.sides.add(side);
  r.k++; // k: syncs
  count();
  return stop(state, () => {
    r.e();
    if (r.sides.delete(side)) r.k--;
    globalThis.removeEventListener?.("online", online);
    clearInterval(beat);
    lost();
    clearTimeout(timer);
  });
};
