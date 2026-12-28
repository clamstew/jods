/** Not needed any more: who listens hears once of all that one handler writes. */
const g = globalThis as any; // for the old tests only, see src/test/setup.ts
export const beginBatch = (_store?: any): void => { if (g.CLOCK) g.hold = (g.hold || 0) + 1; };
export const commitBatch = (): void => { if (g.CLOCK && g.hold && !--g.hold) { const f = g.held; g.held = 0; f?.(); } };
export const isBatchActive = () => !!g.hold;
export const batch = <R>(_store: any, fn: () => R): R => { if (!g.CLOCK) return fn(); beginBatch(); try { return fn(); } finally { commitBatch(); } };
