import { act, render } from "@testing-library/react";
import React, { StrictMode } from "react";
import { expect, it, vi } from "vitest";
import { store } from "../../index";
import { usePersist } from "../../frameworks/react/usePersist";

const wait = (ms = 20) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const slow = () => ({
  getItem: vi.fn(() => new Promise<string | null>((done) => setTimeout(done, 10, null))),
  setItem: vi.fn(async () => {}),
  removeItem: vi.fn(async () => {}),
});

it("unmounting while the store loads ends saving", async () => {
  const storage = slow();
  const s = store({ a: 0 });
  const App = () => (usePersist(storage, s, { key: "k", debounceMs: 1 }), null);

  const early = render(<App />);
  early.unmount();
  await wait();
  s.a++;
  await wait();
  expect(storage.setItem).not.toHaveBeenCalled();

  // Strict mode mounts twice; one write is one save
  const page = render(<App />, { wrapper: StrictMode });
  await wait();
  s.a++;
  await wait();
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  page.unmount();
});
