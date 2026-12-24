
## A shorter form for components

A component that only gets props or reads stores, and shows them, can be one function. `define` is in `lib/define.ts`:

```ts
import { define } from "../lib/define";

define("open-count", () => html`<p>${open()} open</p>`);

define("todo-label", { todo: null as Todo | null }, ({ todo }) => html`<b>${todo?.text}</b>`);
```

It takes the tag, the props with their defaults if there are any, and what a class has in `render()`. It makes the same kind of element: it draws again when a store value it has read changes, and is used like any other tag.

Write a class when the component has state of its own, methods, or something to start and stop. To switch, put the props and the function into a class.
