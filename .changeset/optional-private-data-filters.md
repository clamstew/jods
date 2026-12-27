---
"jods": major
---

Filters for private data are an import. `denyList`, `allowList`, `sensitiveKeys` and `persistenceFilter` of `jods/persist`, and `sensitiveKeys`, `allowKeys` and `allowPaths` of `jods/sync`, now throw. The error names `jods/persist/filter` or `jods/sync/protect`. A store marked with `NEVER_PERSIST` throws the same way until you pass `filter`.

```js
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";
import { sync } from "jods/sync";
import { protect } from "jods/sync/protect";

persist(localStorage, user, { filter: filter({ denyList: ["password"] }) });
sync(socket, user, { protect: protect({ sensitiveKeys: ["token"] }) });
```

The check for `__proto__`, `constructor` and `prototype` stays in `jods/persist` and `jods/sync`.
