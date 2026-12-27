# 🛠️ Utility Modules

This directory contains utility modules that provide shared functionality across the jods codebase.

## 🔄 reactUtils.ts

This module provides shared access to React for helpers under `jods/react`:

1. **🌳 Tree-shakable imports**: Only import what you need from React
2. **🔗 Peer dependency**: React doesn't need to be bundled with jods
3. **🧰 Consistent implementations**: Standardizes patterns for React hooks and functions

`useJods` itself imports `useSyncExternalStore` directly from `"react"` and requires React 18+.

### 📚 Example Usage

```typescript
import { getUseState, getBasicHooks } from "../utils/reactUtils";

// Get React's useState hook
const useState = getUseState();

// Or several hooks at once
const { useEffect, useRef } = getBasicHooks();
```

### 🧩 Available Functions

- `getReact()`: Returns the host app's React (static import, external in the build)
- `getUseState()`: Gets React's useState hook
- `getUseEffect()`: Gets React's useEffect hook
- `getUseMemo()`: Gets React's useMemo hook
- `getUseRef()`: Gets React's useRef hook
- `getBasicHooks()`: Gets common React hooks (useState, useEffect, useMemo, useRef)
