# 🛠️ Utility Modules

This directory contains utility modules that provide shared functionality across the jods codebase.

## 🔄 reactUtils.ts

This module provides utility functions for dynamically loading React, allowing:

1. **🌳 Tree-shakable imports**: Only import what you need from React
2. **🔗 Peer dependency**: React doesn't need to be bundled with jods
3. **⚡ Dynamic loading**: Handles React loading at runtime with error protection
4. **🧰 Consistent implementations**: Standardizes patterns for React hooks and functions
5. **🔄 Fallback mechanisms**: Provides compatibility with different React versions

### 📚 Example Usage

```typescript
import {
  getUseState,
  getUseSyncExternalStore,
} from "../utils/reactUtils";

// Get React's useState hook
const useState = getUseState();

// Get useSyncExternalStore (with fallbacks for older React versions)
const useSyncExternalStore = getUseSyncExternalStore();
```

### 🧩 Available Functions

- `getReact()`: Returns the host app's React (static import, external in the build)
- `getUseState()`: Gets React's useState hook
- `getUseEffect()`: Gets React's useEffect hook
- `getUseSyncExternalStore()`: Gets React's useSyncExternalStore with fallbacks
- `getBasicHooks()`: Gets common React hooks (useState, useEffect)
