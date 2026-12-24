# State in the component: plain class fields are state

`class X extends Component { count = 0; items = [] }`. When the element is first connected, its own fields move into a jods store behind getters.

- Correct (250 programs). Table app 10,208 B gzip, 115 B more than today. Table 408 -> 363 tokens, board 366 -> 354.
- 370 names are already taken by HTMLElement. Of 100 usual app words 34 clash: `title`, `hidden`, `id`, `children`, `role`, `style`, `remove` ... As a field they work (they hide the real one), as a method `remove(id)` breaks `el.remove()`. The table app needed a line for that.
- TypeScript with `useDefineForClassFields: false` (every target below ES2022): `title = "hi"` sets an attribute in the constructor and `createElement` throws.
- Silent, no error: a property set before the class is defined is lost (0, not 5); `count="7"` in the page is ignored; a field first added in `onconnect` is not state; `#private` fields, Set and Map do not draw.
- Private to one element: sharing, saving and undo need `el.state`.
- Missing: attributes, a parent that sets fields before the class is known, a type for `render({ rows })`.
