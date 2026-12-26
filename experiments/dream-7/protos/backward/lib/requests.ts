import { pure, state, watchers } from "./state";

/** `body` is the JSON of the answer, if there was one. `status` is 0 if the server did not answer. */
export class HttpError extends Error {
  constructor(message: string, public status: number, public body?: any) {
    super(message);
  }
}

type JsonOptions = Omit<RequestInit, "body"> & { body?: unknown };

/** fetch() for JSON. Throws an HttpError if the server does not answer, or not with a 2xx. Files go as FormData. */
export async function fetchJson<T = any>(url: string, { body, ...options }: JsonOptions = {}): Promise<T> {
  const init: RequestInit = options;
  if (body !== undefined) {
    init.method ??= "POST";
    const isForm = body instanceof FormData;
    if (!isForm) init.headers = { "content-type": "application/json", ...options.headers };
    init.body = isForm ? body : JSON.stringify(body);
  }
  let status = 0;
  let text = "";
  try {
    const response = await fetch(url, init);
    text = await response.text();
    status = response.status;
  } catch (error) {
    throw options.signal?.aborted ? error : new HttpError(`No answer from ${url}: ${error}`, 0);
  }
  let data;
  let json = true;
  try {
    if (text) data = JSON.parse(text);
  } catch {
    json = false;
  }
  if (status < 200 || status > 299) throw new HttpError(`${url} answered ${status}`, status, data);
  if (!json) throw new HttpError(`${url} did not answer with JSON`, status);
  return data;
}

type Work<T> = {
  busy: boolean;
  data: T | undefined;
  error: (Error & { status?: number; body?: any }) | undefined;
};

async function attempt<T>(work: Work<T>, start: () => Promise<T> | T, signal?: AbortSignal) {
  work.busy = true;
  work.error = undefined;
  try {
    const data = await start();
    if (signal?.aborted) return;
    work.data = data;
  } catch (error: any) {
    if (signal?.aborted) return;
    work.error = error;
    if (!(error instanceof HttpError)) console.error(error); // perhaps a mistake in the app
  }
  work.busy = false;
}

/** Work that a person starts, such as sending a form. While it is busy, `run()` does nothing. */
export function action<A extends any[], T>(start: (...args: A) => Promise<T>) {
  const work = state({
    busy: false,
    data: undefined as T | undefined,
    error: undefined as Work<T>["error"],
    async run(...args: A) {
      if (work.busy) return;
      work.data = undefined;
      await attempt(work, () => start(...args));
    },
  });
  return work;
}

/**
 * Data that belongs to a key. When the key changes, the old data goes and `load` runs again.
 * An empty key ("", null, undefined or false) loads nothing.
 */
export function query<K, T>(
  key: () => K,
  load: (key: Exclude<K, "" | null | undefined | false>, signal: AbortSignal) => Promise<T>,
  { wait = 0 } = {}
) {
  const work = state({
    busy: false,
    data: undefined as T | undefined,
    error: undefined as Work<T>["error"],
    reload: () => start(0),
  });
  let last: string | undefined;
  let stop = new AbortController();
  const start = (delay: number) => {
    stop.abort();
    stop = new AbortController();
    const { signal } = stop;
    const value: any = pure(key);
    work.error = undefined;
    work.busy = value !== "" && value != null && value !== false;
    if (work.busy)
      setTimeout(() => signal.aborted || attempt(work, () => load(value, signal), signal), delay);
  };
  const look = () => {
    const text = JSON.stringify(pure(key)) ?? "";
    if (text === last) return;
    last = text;
    work.data = undefined;
    start(wait);
  };
  watchers.add(look);
  look();
  return work;
}
