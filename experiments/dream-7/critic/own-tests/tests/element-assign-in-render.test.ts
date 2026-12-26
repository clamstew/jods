import { afterEach, describe, expect, it } from "vitest";
import { JodsElement } from "jods/element";
import { store } from "jods";
import { assign } from "/tmp/claude-0/s/136392346579/scratchpad/dream/main/src/core/store/engine";

afterEach(() => document.body.replaceChildren());

const later = () => new Promise((done) => setTimeout(done, 0));

/** An element that changes a value it has read already, once, while it draws. */
async function draw(name: string, write: (s: any) => void, field: boolean) {
  const s = store({ n: 0 });
  let fix = false;
  class Fixer extends JodsElement {
    store = field ? s : undefined;
    render() {
      const { n } = s;
      if (fix && n < 1) write(s);
      this.textContent = String(n);
    }
  }
  Fixer.define(name);
  const el = document.createElement(name) as Fixer;
  document.body.append(el);
  await later();
  fix = true;
  el.update();
  await later();
  return el.textContent;
}

describe("a write in render() to a value it has read draws again", () => {
  it.each([
    ["assignment, store field", "x-fix-a", (s: any) => (s.n = 1), true],
    ["assign, store field", "x-fix-b", (s: any) => assign(s, { n: 1 }), true],
    ["assignment, no field", "x-fix-c", (s: any) => (s.n = 1), false],
    ["assign, no field", "x-fix-d", (s: any) => assign(s, { n: 1 }), false],
  ])("%s", async (_, name, write, field) => {
    expect(await draw(name, write, field)).toBe("1");
  });
});
