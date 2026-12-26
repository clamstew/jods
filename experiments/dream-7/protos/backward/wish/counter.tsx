import { page, state } from "wish";

const counter = state({ count: 0 });

page(() => (
  <>
    <button onClick={() => counter.count--}>-</button>
    <b>{counter.count}</b>
    <button onClick={() => counter.count++}>+</button>
  </>
));
