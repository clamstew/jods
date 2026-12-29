/**
 * Connect-scoped `this.signal` AbortSignal on JodsElement.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { flush } from "../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

function warnText(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).join("\n");
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("JodsElement this.signal", () => {
  it("does not construct AbortController until this.signal is read", () => {
    const spy = vi.spyOn(globalThis, "AbortController");
    class El extends JodsElement {
      onconnect() {
        /* no signal read */
      }
      render() {
        this.textContent = "ok";
      }
    }
    define(uniqueName("sig-lazy"), El);
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("ok");
    expect(spy).not.toHaveBeenCalled();
  });

  it("returns a live signal while connected; same instance on repeated reads", () => {
    class El extends JodsElement {
      sig!: AbortSignal;
      onconnect() {
        this.sig = this.signal;
      }
    }
    define(uniqueName("sig-live"), El);
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.sig.aborted).toBe(false);
    expect(el.signal).toBe(el.sig);
    expect(el.signal).toBe(el.signal);
  });

  it("aborts the connect signal and fires abort on disconnect", () => {
    let aborted = false;
    class El extends JodsElement {
      sig!: AbortSignal;
      onconnect() {
        this.sig = this.signal;
        this.sig.addEventListener("abort", () => {
          aborted = true;
        });
      }
    }
    define(uniqueName("sig-abort"), El);
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.sig.aborted).toBe(false);
    el.remove();
    flush();
    expect(aborted).toBe(true);
    expect(el.sig.aborted).toBe(true);
  });

  it("addEventListener(..., { signal }) works while connected and stops after disconnect", () => {
    const calls: number[] = [];
    class El extends JodsElement {
      onconnect() {
        window.addEventListener("sig-test-evt", () => calls.push(1), {
          signal: this.signal,
        });
      }
    }
    define(uniqueName("sig-ael"), El);
    const el = new El();
    document.body.appendChild(el);
    window.dispatchEvent(new Event("sig-test-evt"));
    flush();
    expect(calls).toEqual([1]);
    el.remove();
    window.dispatchEvent(new Event("sig-test-evt"));
    flush();
    expect(calls).toEqual([1]);
  });

  it("disconnect + reconnect yields a fresh non-aborted AbortSignal", () => {
    class El extends JodsElement {
      sig!: AbortSignal;
      onconnect() {
        this.sig = this.signal;
      }
    }
    define(uniqueName("sig-re"), El);
    const el = new El();
    document.body.appendChild(el);
    const first = el.sig;
    flush();
    expect(first.aborted).toBe(false);
    el.remove();
    flush();
    expect(first.aborted).toBe(true);
    document.body.appendChild(el);
    flush();
    expect(el.sig).not.toBe(first);
    expect(el.sig.aborted).toBe(false);
  });

  it("reading this.signal before connect, in build(), and after disconnect returns aborted + warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let buildSig: AbortSignal | undefined;
    class El extends JodsElement {
      build() {
        buildSig = this.signal;
      }
    }
    define(uniqueName("sig-warn"), El);
    const el = new El();

    const before = el.signal;
    flush();
    expect(before.aborted).toBe(true);
    expect(warnText(warn)).toMatch(/this\.signal/);
    expect(warnText(warn)).toMatch(/disconnected|build\(\)/);

    warn.mockClear();
    document.body.appendChild(el);
    flush();
    expect(buildSig!.aborted).toBe(true);
    expect(warnText(warn)).toMatch(/this\.signal/);

    warn.mockClear();
    const live = el.signal;
    flush();
    expect(live.aborted).toBe(false);
    expect(warn).not.toHaveBeenCalled();

    el.remove();
    warn.mockClear();
    const after = el.signal;
    flush();
    expect(after.aborted).toBe(true);
    expect(after).not.toBe(live);
    expect(warnText(warn)).toMatch(/this\.signal/);
  });

  it("does not warn when NODE_ENV is production", () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      class El extends JodsElement {}
      define(uniqueName("sig-prod"), El);
      const el = new El();
      flush();
      expect(el.signal.aborted).toBe(true);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("production dist strips the disconnected-signal warning (0 B)", () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;
    const code = readFileSync(distElement, "utf8");
    expect(code).not.toMatch(/this\.signal read while disconnected/);
    expect(code).not.toMatch(/listeners survive reconnects/);
  });

  it("abort listener mutating a tracked store does not trigger a ghost render()", async () => {
    const s = store({ n: 0 });
    let renders = 0;
    class El extends JodsElement {
      onconnect() {
        this.signal.addEventListener("abort", () => {
          s.n++;
        });
      }
      render() {
        renders++;
        this.textContent = String(s.n);
      }
    }
    define(uniqueName("sig-ghost"), El);
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(renders).toBe(1);
    expect(el.textContent).toBe("0");
    el.remove();
    flush();
    expect(s.n).toBe(1);
    await tick();
    expect(renders).toBe(1);
  });

  it("an abort listener that puts the element back gets a live signal", () => {
    class El extends JodsElement {
      sig!: AbortSignal;
      onconnect() {
        this.sig = this.signal;
      }
    }
    define(uniqueName("sig-back"), El);
    const el = new El();
    document.body.appendChild(el);
    el.sig.addEventListener("abort", () => document.body.appendChild(el));
    el.remove();
    flush();
    expect(el.isConnected).toBe(true);
    expect(el.signal).toBe(el.sig);
    expect(el.signal.aborted).toBe(false);
  });

  it("runs ondisconnect before the abort", () => {
    const log: string[] = [];
    class El extends JodsElement {
      n = 0;
      timer = "";
      onconnect() {
        const id = ++this.n;
        this.timer = `timer ${id}`;
        log.push(`connect ${id}`);
        this.signal.addEventListener("abort", () => {
          log.push(`abort ${id}`);
          if (id === 1) document.body.appendChild(this);
        });
      }
      ondisconnect() {
        log.push(`clear ${this.timer}`);
        this.timer = "";
      }
    }
    define(uniqueName("sig-order"), El);
    const el = new El();
    document.body.appendChild(el);
    el.remove();
    flush();
    expect(log).toEqual(["connect 1", "clear timer 1", "abort 1", "connect 2"]);
    expect(el.timer).toBe("timer 2");
    el.remove();
  });

  it("still aborts when ondisconnect throws", () => {
    class El extends JodsElement {
      failed = false;
      ondisconnect() {
        if (this.failed) return; // removed again after the test
        this.failed = true;
        throw new Error("from ondisconnect");
      }
    }
    define(uniqueName("sig-throw"), El);
    const el = new El();
    document.body.appendChild(el);
    const { signal } = el;
    flush();
    expect(() => el.disconnectedCallback()).toThrow("from ondisconnect");
    expect(signal.aborted).toBe(true);
  });

  it('subclass static props = { signal: "ok" } still works without breaking', () => {
    class El extends JodsElement {
      static props = { signal: "ok" };
    }
    define(uniqueName("sig-prop"), El);
    const el = new El() as any;
    document.body.appendChild(el);
    flush();
    expect(el.signal).toBe("ok");
    el.signal = "next";
    flush();
    expect(el.signal).toBe("next");
    el.setAttribute("signal", "attr");
    flush();
    expect(el.signal).toBe("attr");
  });
});
