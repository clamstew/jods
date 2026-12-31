// What has to be an error in the editor (#707): 7.0 took anything for a store for a while. `tsc` checks this file
import { expect, it } from "vitest";
import { batch } from "../../batch";
import { useJods } from "../../frameworks/react/useJods";
import { history } from "../../history";
import { onUpdate, store } from "../../index";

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
  };
  // These are right
  const fine = (): void => {
    useJods(s).user.name.trim();
    useJods(s, (state) => state.n).toFixed();
    history(s).undo();
    batch(s, () => 1).toFixed();
    onUpdate(s, () => s.n);
    onUpdate(s.list, () => s.list.length);
    const copy: { n: number } = s;
    void copy;
  };
  expect([typeof never, typeof fine]).toEqual(["function", "function"]);
});
