import { json, store } from "jods";

/** What a visitor can ask the duck for. */
export type Request = "feed" | "nap" | "hood" | "hoodie";

/** One line of code: the text on screen, and the same line for the computer. */
interface Line {
  code: string;
  run: () => void;
  bubble: Bubble;
}

export type Bubble =
  | ""
  | "fed"
  | "full"
  | "sorry"
  | "asleep"
  | "awake"
  | "hoodOff"
  | "hoodOn"
  | "hoodie";

/** More acorns than this do not fit in Pip's cheeks. */
export const CHEEKS = 5;

/** The data behind the header, and the duck that changes it. */
export function createDemo() {
  const pip = store({ mood: "happy", acorns: 2 });
  const duck = store({ hood: true, hoodie: "slate" });
  /** The duck's terminal, and who says what. */
  const screen = store({ typed: "// ready", bubble: "" as Bubble });

  const lines = {
    feed: { code: "pip.acorns++;", run: () => pip.acorns++, bubble: "fed" },
    sneeze: { code: "pip.acorns = 0;", run: () => (pip.acorns = 0), bubble: "sorry" },
    sleep: { code: 'pip.mood = "sleepy";', run: () => (pip.mood = "sleepy"), bubble: "asleep" },
    wake: { code: 'pip.mood = "happy";', run: () => (pip.mood = "happy"), bubble: "awake" },
    hoodOff: { code: "duck.hood = false;", run: () => (duck.hood = false), bubble: "hoodOff" },
    hoodOn: { code: "duck.hood = true;", run: () => (duck.hood = true), bubble: "hoodOn" },
    slate: { code: 'duck.hoodie = "slate";', run: () => (duck.hoodie = "slate"), bubble: "hoodie" },
    teal: { code: 'duck.hoodie = "teal";', run: () => (duck.hoodie = "teal"), bubble: "hoodie" },
    violet: { code: 'duck.hoodie = "violet";', run: () => (duck.hoodie = "violet"), bubble: "hoodie" },
  } satisfies Record<string, Line>;

  const nextHoodie = { slate: lines.teal, teal: lines.violet, violet: lines.slate };

  /** Chosen when the duck starts typing, so two quick clicks go off and on. */
  function lineFor(request: Request | "sneeze"): Line {
    if (request === "nap") return pip.mood === "sleepy" ? lines.wake : lines.sleep;
    if (request === "hood") return duck.hood ? lines.hoodOff : lines.hoodOn;
    if (request === "hoodie") return nextHoodie[duck.hoodie as keyof typeof nextHoodie];
    return lines[request];
  }

  const queue: (Request | "sneeze")[] = [];
  let typing: ReturnType<typeof setTimeout> | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let instant = false;
  let onIdle: ((code: string) => void) | undefined;

  function speak(bubble: Bubble) {
    clearTimeout(quiet);
    screen.bubble = bubble;
    if (bubble) quiet = setTimeout(() => (screen.bubble = ""), 3500);
  }

  function next() {
    typing = undefined;
    const request = queue.shift();
    if (!request) return;
    const line = lineFor(request);
    speak("");
    type(line, instant ? line.code.length : 1);
  }

  function type(line: Line, length: number) {
    screen.typed = line.code.slice(0, length);
    if (length < line.code.length) {
      // Type faster when more clicks are waiting.
      const step = instant ? line.code.length : queue.length ? 4 : 1;
      typing = setTimeout(() => type(line, length + step), 24);
      return;
    }
    line.run();
    speak(line.bubble);
    if (pip.acorns > CHEEKS) {
      queue.unshift("sneeze");
      speak("full");
      typing = setTimeout(next, 1100);
    } else if (queue.length) {
      typing = setTimeout(next, 160);
    } else {
      typing = undefined;
      onIdle?.(line.code);
    }
  }

  return {
    pip,
    duck,
    screen,
    /** Every request runs, one after the other. */
    ask(request: Request) {
      queue.push(request);
      if (!typing) next();
    },
    /** `idle` hears the last line once the duck has caught up. A running line goes on. */
    set(options: { instant: boolean; idle: (code: string) => void }) {
      instant = options.instant;
      onIdle = options.idle;
    },
    stop() {
      clearTimeout(typing);
      clearTimeout(quiet);
      typing = undefined;
      queue.length = 0;
    },
  };
}

export type Demo = ReturnType<typeof createDemo>;

/** An object the way you would write it: { mood: "happy", acorns: 3 } */
export function show(data: object): string {
  const fields = Object.entries(json(data) as object).map(
    ([key, value]) => `${key}: ${JSON.stringify(value)}`
  );
  return `{ ${fields.join(", ")} }`;
}

