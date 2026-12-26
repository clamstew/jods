// All changes of one click are one step already.
export const batch = <T>(_: object, fn: () => T): T => fn();
