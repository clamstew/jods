// useJods() in a component that reads nothing of the state it returns: it hears of everything, as in 6.x
import { act, cleanup, render } from "@testing-library/react";
import { h, render as draw } from "preact";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../index";
import { useJods as inPreact } from "../../frameworks/preact/useJodsPreact";
import { useJods as inReact } from "../../frameworks/react/useJods";

afterEach(cleanup);
const start = () => store<any>({ count: 0, other: 0 });
const soon = () => new Promise((done) => setTimeout(done, 30));
const cases: [string, (s: any, state: any) => unknown, number[]][] = [
  ["it reads the store itself", (s) => s.count, [1, 1]],
  ["it reads nothing", () => "x", [1, 1]],
  ["it reads one key of the state", (_, state) => state.count, [1, 0]],
];

describe.each(cases)("%s", (_, read, [count, other]) => {
  it("Preact", async () => {
    const s = start(), el = document.createElement("div");
    let drawn = 0;
    const View = () => (drawn++, h("b", null, String(read(s, inPreact(s)))));
    draw(h(View, null), el);
    await soon();
    const first = drawn;
    s.count = 5;
    await soon();
    expect([drawn - first, el.textContent]).toEqual([count, String(read(s, s))]);
    s.other = 5;
    await soon();
    expect(drawn - first).toBe(count + other);
    draw(null, el);
  });
  it("React", async () => {
    const s = start();
    let drawn = 0;
    const View = () => (drawn++, createElement("b", null, String(read(s, inReact(s)))));
    const { container } = render(createElement(View));
    await act(soon);
    const first = drawn;
    await act(async () => { s.count = 5; });
    expect([drawn - first, container.textContent]).toEqual([count, String(read(s, s))]);
    await act(async () => { s.other = 5; });
    expect(drawn - first).toBe(count + other);
  });
});
