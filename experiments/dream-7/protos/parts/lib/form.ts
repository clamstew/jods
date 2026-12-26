import { store } from "jods";
import { Bound } from "../../today/lib/html/index";

/** `[object, "key", message]`. No message (`false`, `null`, `""`) means that the field is right. */
export type Check = readonly [object: any, key: string, message: string | false | null | undefined];

/** Throw it in `send` when the server says no: a text for the whole form, and texts for single fields. */
export class FormError extends Error {
  constructor(message: string, readonly fields: Check[] = []) {
    super(message);
  }
}

export interface Form<R> {
  /** For `value=` or `checked=`: like `bind()`, and the form knows the field. */
  bind<T extends object>(data: T, key: keyof T & string): any;
  /** The message to show at this field now, or `null`. */
  message<T extends object>(data: T, key: keyof T & string): string | null;
  /** Checks everything. If something is wrong, all messages show, and the first wrong field gets the focus. */
  send(): Promise<R | undefined>;
  /** Is everything right? */
  readonly ok: boolean;
  /** Is it being sent? */
  readonly busy: boolean;
  /** What went wrong while sending, if it does not belong to a field. */
  readonly problem: string;
  /** What `send` has returned the last time. */
  readonly result: R | undefined;
  /** Forgets all messages. This happens by itself after sending. */
  clear(): void;
}

let count = 0;
const numbers = new WeakMap<object, number>();
const name = (data: object, key: string) => {
  if (!numbers.has(data)) numbers.set(data, ++count);
  return numbers.get(data) + "." + key;
};

export function form<R = void>({ check, send, show = "leave" }: {
  /** All rules of the form. It runs again after each change. */
  check: () => Check[];
  /** Runs when everything is right. */
  send: () => R | Promise<R>;
  /** When does a message appear: when the field is left, or only after sending? */
  show?: "leave" | "send";
}): Form<R> {
  const state = store({ busy: false, problem: "", result: undefined as any, shown: {} as Record<string, boolean>, server: {} as Record<string, string> });
  const elements = new Map<string, HTMLElement>();
  const wrong = () => check().filter(([, , message]) => message);
  class Field extends Bound {
    leave() {
      if (show === "leave") state.shown[name(this.data, this.key as string)] = true;
    }
    take(el: any) {
      delete state.server[name(this.data, this.key as string)];
      super.take(el);
    }
    show(el: any) {
      elements.set(name(this.data, this.key as string), el);
      super.show(el);
    }
  }
  const focus = (fields: Check[]) => {
    const found = fields.map(([data, key]) => elements.get(name(data, key))).filter((el) => el?.isConnected) as HTMLElement[];
    found.sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))[0]?.focus();
  };
  const clear = () => void Object.assign(state, { shown: {}, server: {} });
  return {
    bind: (data, key) => new Field(data, key),
    message(data, key) {
      const id = name(data, key);
      return state.server[id] || (state.shown[id] && (wrong().find((one) => name(one[0], one[1]) === id)?.[2] as string)) || null;
    },
    async send() {
      if (state.busy) return;
      Object.assign(state, { problem: "", server: {}, result: undefined });
      const fields = wrong();
      for (const [data, key] of fields) state.shown[name(data, key)] = true;
      if (fields.length) return focus(fields) as undefined;
      state.busy = true;
      try {
        state.result = await send();
        clear();
        return state.result;
      } catch (error: any) {
        const at: Check[] = error?.fields ?? [];
        for (const [data, key, message] of at) state.server[name(data, key)] = message as string;
        state.problem = at.length ? "" : error?.message || String(error);
        setTimeout(() => focus(at));
      } finally {
        state.busy = false;
      }
    },
    clear,
    get ok() {
      return !wrong().length;
    },
    get busy() {
      return state.busy;
    },
    get problem() {
      return state.problem;
    },
    get result() {
      return state.result;
    },
  };
}
