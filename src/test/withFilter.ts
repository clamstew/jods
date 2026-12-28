/**
 * `persist()` and `sync()` with the filter options written as before 6.0, for tests of what the filters do.
 * That an app gets an error for these is in `filter-import.test.ts`.
 */
import { persist as persist0, type PersistOptions } from "../persist";
import { filter, type FilterRules } from "../persist/filter";
import { sync as sync0, type SyncOptions as Options } from "../sync";
import type { ProtectRules } from "../sync/protect";
import { protect } from "../sync/protect";

export type SyncOptions<T extends object = any> = Options<T> & ProtectRules<T>;

export const persist = (storage: any, stores: any, { sensitiveKeys, allowList, denyList, persistenceFilter, ...rest }: PersistOptions<any> & FilterRules = {}): any =>
  persist0(storage, stores, { ...rest, filter: filter({ sensitiveKeys, allowList, denyList, persistenceFilter }) });

export const sync = (socket: Parameters<typeof sync0>[0], store: any, options: SyncOptions = {}): (() => void) => {
  const { sensitiveKeys, allowKeys, allowPaths } = options;
  // Not a copy: a test can read the options later
  const rest: any = Object.create(options, Object.fromEntries(["sensitiveKeys", "allowKeys", "allowPaths"].map((name) => [name, { value: undefined }])));
  if (sensitiveKeys || allowKeys || allowPaths) rest.protect = protect({ sensitiveKeys, allowKeys, allowPaths } as ProtectRules<any>);
  return sync0(socket, store, rest);
};
