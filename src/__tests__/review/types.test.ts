// What has to be an error in the editor (#707): 7.0 took anything for a store for a while. `tsc` checks this file
import { expect, it } from "vitest";
import { batch } from "../../batch";
import { useJods } from "../../frameworks/react/useJods";
import { history } from "../../history";
import { onUpdate, store } from "../../index";
import { persist, sync } from "../../live";
import { persist as save, serve } from "../../live/server";

it("only a store is a store", () => {
  const s = store({ user: { name: "Ann" }, list: [1], n: 5 });
  const never = (): void => {
    // @ts-expect-error an object from inside of a store
    useJods(s.user);
    // @ts-expect-error a list from inside of a store
    history(s.list);
    // @ts-expect-error a number
    batch(5, () => {});
    // @ts-expect-error an object that is no store
    history({ n: 1 });
    // @ts-expect-error a plain object is no store
    persist({ a: 1 }, "k");
    // @ts-expect-error a plain object is no store
    sync({ a: 1 }, "/live");
    // @ts-expect-error a plain object is no store
    serve({ a: 1 }, { addEventListener() {} });
    // @ts-expect-error a plain object is no store
    save({ a: 1 }, "board.jsonl");
  };
  // These are right
  const fine = (): void => {
    useJods(s).user.name.trim();
    useJods(s, (state) => state.n).toFixed();
    history(s).undo();
    persist(s, "k");
    sync(s, "/live");
    serve(s, { addEventListener() {} });
    save(s, "board.jsonl");
    batch(s, () => 1).toFixed();
    onUpdate(s, () => s.n);
    onUpdate(s.list, () => s.list.length);
    const copy: { n: number } = s;
    void copy;
  };
  expect([typeof never, typeof fine]).toEqual(["function", "function"]);
});
