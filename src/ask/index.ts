/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
import { G, subscribe, untracked } from "../core/store/engine";
import { store } from "../core/store";

/** The server did not do what it was asked. */
export class AskError extends Error {
  /** The status of the answer, for example 404. 0: there was none. */
  declare readonly status: number;
  /** What the server sent with it: its JSON, or a text. */
  declare readonly data: any;
  constructor(text: string, status: number, data?: unknown, cause?: unknown) {
    super(text);
    this.name = "AskError";
    this.status = status;
    this.data = data;
    if (cause) (this as any).cause = cause;
  }
}

/** Asks the server for JSON. */
export interface Get {
  /**
   * Like `fetch()`, but it gives the JSON of the answer, and throws an `AskError` when there is no good one.
   * `json` is sent as the body. In `action()`, and with a body, it is a POST if you name no other method.
   */
  <T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T>;
  /** Waits until nobody has typed for so long. Does not wait when it runs for `again()` or `every`. */
  wait(ms: number): Promise<void>;
  /** Ends when the answer is not needed any more. */
  readonly signal: AbortSignal;
}

/** What `ask()` knows. All of it can be read in `render()`, and there it can be read by many components. */
export interface Ask<T> {
  /** The last good answer. */
  readonly value: T | undefined;
  /** Is it asking for what is in the stores now? Until then `value` is the answer before. Stays false for `every`. */
  readonly busy: boolean;
  /** Why the last try failed. */
  readonly error: Error | undefined;
  /** Asks again, now. */
  again(): void;
  /** Ends it. */
  stop(): void;
}

const getter = (signal: AbortSignal, method?: string, quick?: boolean, limit?: number): Get =>
  Object.assign(
    async (url: string, { json, ...init }: RequestInit & { json?: unknown } = {}): Promise<any> => {
      const headers = new Headers(init.headers);
      if (json !== undefined) {
        if (!headers.has("content-type")) headers.set("content-type", "application/json");
        init = { body: JSON.stringify(json), ...init };
      }
      let answer: Response, data: any, bad: unknown;
      // An answer that never comes would end `every`
      const late = new AbortController(), timer = limit && setTimeout(() => late.abort(), limit), stop = () => late.abort(signal.reason);
      signal.addEventListener("abort", stop);
      try {
        answer = await fetch(url, { method: init.body ? "POST" : method, signal: late.signal, ...init, headers });
        data = await answer.text();
      } catch (error) {
        throw signal.aborted ? error : new AskError(`${url}: no answer`, 0, undefined, error);
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
      }
      try {
        if (data) data = JSON.parse(data);
        else data = undefined;
      } catch (error) {
        bad = error;
      }
      if (!answer.ok || bad) throw new AskError(`${url}: ${answer.ok ? "the answer is not JSON" : answer.status}`, answer.status, data, bad);
      return data;
    },
    {
      signal,
      wait: (ms: number) =>
        new Promise<void>((done, stop) => {
          if (quick) return done();
          const timer = setTimeout(done, ms);
          signal.addEventListener("abort", () => (clearTimeout(timer), stop(signal.reason)));
        }),
    }
  );

/** A failed request is for the page to show. Anything else is a mistake in the code, so it is in the console too. */
const told = (error: unknown): Error => {
  if (!(error instanceof AskError)) console.error(error);
  return error instanceof Error ? error : new Error(String(error));
};

const drawn = new WeakMap<object, [turn: number, n: number]>();

/**
 * A value that comes from a server, and follows your stores.
 *
 * ```ts
 * const found = ask(async (get) => {
 *   const text = search.text.trim();
 *   if (!text) return [];
 *   await get.wait(300);
 *   return get<Product[]>(`/api/products?q=${encodeURIComponent(text)}`);
 * });
 * found.busy ? "Searching" : found.error ? "That failed" : found.value.length;
 * ```
 *
 * It asks at once, and again each time something changes that it has read before its first `await`. An answer that comes
 * too late is dropped. When it asks for something new and that fails, `value` is gone. `every: 5000` asks again 5 seconds after each
 * answer, and when that fails, `value` stays. The function gets the last answer too: `ask<Row[]>(async (get, last = []) => [...last, ...more])`. Make it where the store is, not in `render()`: it would ask again with each drawing.
 */
export function ask<T>(fn: (get: Get, last: T | undefined) => Promise<T> | T, { every }: { every?: number } = {}): Ask<T> {
  // A component that is new can make one while another one draws. But who makes one in each drawing will never see an answer
  if (G.cur) {
    const [turn, n] = drawn.get(G.cur) ?? [-1, 0];
    if (turn !== G.turn) drawn.set(G.cur, [G.turn, n + 1]);
    if (turn !== G.turn && n === 20) console.error("[jods/ask] ask() in a render() asks again with each drawing. Make it outside, next to the store.");
  }
  const state: { value: T | undefined; busy: boolean; error: Error | undefined } = store({ value: undefined, busy: false, error: undefined } as any) as any,
    turn = store({ n: 0 });
  let last: AbortController | undefined, text: unknown, timer: any, quick = false, quiet = false, own = false;
  const off = subscribe(undefined, () => {
    void turn.n;
    last?.abort();
    clearTimeout(timer);
    const { signal } = (last = new AbortController()), again = quick, get = getter(signal, undefined, quick, 30_000), silent = quiet;
    quick = quiet = false;
    let answer: Promise<T>;
    try {
      own = true; // it can read its last answer, and does not ask again because of the next one
      answer = Promise.resolve(fn(get, untracked(() => state.value)));
    } catch (error) {
      answer = Promise.reject(error);
    } finally {
      own = false;
    }
    if (!silent) untracked(() => ((state.busy = true), (state.error = undefined)));
    const end = (write: () => void) => {
      if (signal.aborted) return;
      write();
      state.busy = false;
      if (every) {
        timer = setTimeout(() => ((quick = quiet = true), turn.n++), every);
        timer.unref?.(); // in Node: a program can end
      }
    };
    answer.then(
      (value) =>
        end(() => {
          const now = every && JSON.stringify(value); // the same answer again is no news
          if (!now || now !== text) state.value = value;
          text = now;
          state.error = undefined;
        }),
      (error) =>
        end(() => {
          if (!again) state.value = text = undefined; // what is there belongs to another question
          state.error = told(error);
        })
    );
  });
  return Object.defineProperties({} as Ask<T>, {
    value: { get: () => (own ? untracked(() => state.value) : state.value), enumerable: true },
    busy: { get: () => state.busy, enumerable: true },
    error: { get: () => state.error, enumerable: true },
    again: { value: () => ((quick = true), (quiet = false), untracked(() => void turn.n++)) },
    stop: { value: () => (off(), clearTimeout(timer), last?.abort(), (state.busy = false)) },
  });
}

/** What `action()` gives: call it, and read how it goes. */
export interface Action<A extends unknown[]> {
  /** Does it. Gives true when it worked, and false when it failed. It never throws. */
  (...args: A): Promise<boolean>;
  /** Is it running? Two calls at the same time both run, so disable the button. */
  readonly busy: boolean;
  /** Why the last try failed. Gone when the next one begins. */
  readonly error: Error | undefined;
}

/**
 * Something that is sent to a server when somebody asks for it.
 *
 * ```ts
 * const send = action(async (post) => {
 *   await post("/api/orders", { json: { email: form.email } });
 *   form.email = "";
 * });
 * html`<button ?disabled=${send.busy} @click=${() => send()}>Send</button> ${send.error && "That failed"}`;
 * ```
 */
export function action<A extends unknown[]>(fn: (post: Get, ...args: A) => unknown): Action<A> {
  const state = store({ runs: 0, error: undefined } as { runs: number; error: Error | undefined });
  return Object.defineProperties(
    async (...args: A) => {
      untracked(() => state.runs++);
      state.error = undefined;
      try {
        await fn(getter(new AbortController().signal, "POST"), ...args);
        return true;
      } catch (error) {
        state.error = told(error);
        return false;
      } finally {
        untracked(() => state.runs--);
      }
    },
    { busy: { get: () => !!state.runs }, error: { get: () => state.error } }
  ) as Action<A>;
}
