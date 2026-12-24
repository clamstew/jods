---
"jods": minor
---

TypeScript: `class UserCard extends JodsElement<typeof UserCard.props>` types the props everywhere: `this.size`, `render({ size }: UserCard)` and `card.size = 64` from other code. You need no `declare` fields and no interface below the class. Only types change; `extends JodsElement` works as before.
