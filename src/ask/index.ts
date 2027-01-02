/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
import { subscribe, untracked } from "../core/store/engine";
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
   * `json` is sent as the body, with POST if you name no other method.
   */
  <T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T>;
  /** Waits until nobody has typed for so long. Does not wait when it runs for `again()` or `every`. */
  wait(ms: number): Promise<void>;
  /** Ends when the answer is not needed any more. */
  readonly signal: AbortSignal;
}

/** What `ask()` knows. All of it can be read in `render()`. */
export interface Ask<T> {
  /** The last good answer. */
  readonly value: T | undefined;
  /** Is it asking for what is in the stores now? Until then `value` is an older answer. Stays false for `every`. */
  readonly busy: boolean;
  /** Why the last try failed. */
  readonly error: Error | undefined;
  /** Asks again, now. */
  again(): void;
  /** Ends it. */
  stop(): void;
}

const getter = (signal: AbortSignal, quick?: boolean): Get =>
  Object.assign(
    async (url: string, { json, ...init }: RequestInit & { json?: unknown } = {}): Promise<any> => {
      const headers = new Headers(init.headers);
      if (json !== undefined) {
        if (!headers.has("content-type")) headers.set("content-type", "application/json");
        init = { method: "POST", body: JSON.stringify(json), ...init };
      }
      let answer: Response, data: any, bad: unknown;
      try {
        answer = await fetch(url, { signal, ...init, headers });
        data = await answer.text();
      } catch (error) {
        throw signal.aborted ? error : new AskError(`${url}: no answer`, 0, undefined, error);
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
 * too late is dropped, so `value` never belongs to an older question. `every: 5000` asks again 5 seconds after each answer;
 * when that fails, `value` stays.
 */
export function ask<T>(fn: (get: Get) => Promise<T> | T, { every }: { every?: number } = {}): Ask<T> {
  const state: { value: T | undefined; busy: boolean; error: Error | undefined } = store({ value: undefined, busy: false, error: undefined } as any) as any,
    turn = store({ n: 0 });
  let last: AbortController | undefined, timer: any, quick = false, quiet = false;
  const off = subscribe(undefined, () => {
    void turn.n;
    last?.abort();
    clearTimeout(timer);
    const { signal } = (last = new AbortController()), get = getter(signal, quick), silent = quiet;
    quick = quiet = false;
    let answer: Promise<T>;
    try {
      answer = Promise.resolve(fn(get));
    } catch (error) {
      answer = Promise.reject(error);
    }
    if (!silent) untracked(() => ((state.busy = true), (state.error = undefined)));
    const end = (write: () => void) => {
      if (signal.aborted) return;
      write();
      state.busy = false;
      if (every) timer = setTimeout(() => ((quick = quiet = true), turn.n++), every);
    };
    answer.then(
      (value) => end(() => ((state.value = value), (state.error = undefined))),
      (error) => end(() => (state.error = told(error)))
    );
  });
  return Object.defineProperties({} as Ask<T>, {
    value: { get: () => state.value, enumerable: true },
    busy: { get: () => state.busy, enumerable: true },
    error: { get: () => state.error, enumerable: true },
    again: { value: () => ((quick = true), (quiet = false), untracked(() => void turn.n++)) },
    stop: { value: () => (off(), clearTimeout(timer), last?.abort()) },
  });
}

/** What `action()` gives: call it, and read how it goes. */
export interface Action<A extends unknown[], T> {
  /** Does it. While it runs, another call does nothing. Gives what your function gives, or nothing when it failed. */
  (...args: A): Promise<T | undefined>;
  /** Is it running? */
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
export function action<A extends unknown[], T>(fn: (post: Get, ...args: A) => Promise<T> | T): Action<A, T> {
  const state = store({ busy: false, error: undefined } as { busy: boolean; error: Error | undefined });
  return Object.defineProperties(
    async (...args: A) => {
      if (untracked(() => state.busy)) return;
      state.busy = true;
      state.error = undefined;
      try {
        return await fn(getter(new AbortController().signal), ...args);
      } catch (error) {
        state.error = told(error);
      } finally {
        state.busy = false;
      }
    },
    { busy: { get: () => state.busy }, error: { get: () => state.error } }
  ) as Action<A, T>;
}
