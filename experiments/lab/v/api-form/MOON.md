# Forms: `bind=${[s, "name"]}` and `.value=${ref(s).name}`

One form with six fields (`api/forms/`): text, number, checkbox, select, radio, textarea. Typed into with real keys, changed from outside in between.

| | lines | tokens | right? |
| --- | ---: | ---: | --- |
| today: `.value` and `@input` on each | 11 | 427 | number field loses a leading minus |
| one `@input` on the form | 12 | 341 | same |
| `bind=${[s, "name"]}` | 11 | 299 | yes |
| `.value=${ref(s).name}` | 11 | 301 | yes |

- No fewer lines, 30% fewer tokens. Both together +328 B gzip on `api-own`. The board with a bound input is correct (250 programs).
- The gain is not the length: `bind` knows that "-" and "1." are not a number yet. With `.value=${s.age}` and `valueAsNumber`, typing -0.5 gives 0.5 in today's jods too.
- Mistakes. `bind=${[s, "nmae"]}`: silent, the state gets a new key. `ref(s).nmae`: throws and lists the keys. `bind=${s.name}`: throws with the right line. `.value=${s.name}` with `ref` forgotten: silent, the field is read only.
- `ref` is what TypeScript can check without more types; `[s, "name"]` needs a tuple type.
- Missing: date fields, contenteditable, a field that is checked before it is stored, custom elements with their own `value`, one undo step per field instead of per letter.
