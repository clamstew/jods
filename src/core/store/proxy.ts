// This file will contain proxy-related logic from core.ts

import { StoreState, ProxyContext } from "./types";
import { createSignal, cs } from "./signal";
import {
  SubscriptionContext,
  notifySubscribersForProxySet,
} from "./subscription";
import { STORE_NESTED, bumpStoreGen, STORE_QUIET } from "./store-meta";
import {
  getRawValue,
  shallowClone,
  arrayMutatorMethods,
  getTrap,
  setTrap,
  deletePropertyTrap,
  hasTrap,
  ownKeysTrap,
  getOwnPropertyDescriptorTrap,
} from "./traps";
import { isComputed } from "../computed-value";
import { registerComputedDefinition } from "../computed-hooks";
import { checkStoreStateSerializable } from "./serializable";
import { isBatchingStore, recordBatchNestedRoot } from "../batch";

/** Per-object path meta (#92). Path updates on reuse so moved/shared
 * subtrees attribute nested writes to the current root (#89). No parent
 * pointer / version walk — those hung on cyclic graphs (#101 review). */
type OM = { path: string };

/**
 * Creates the proxy handler for the store instance.
 * The handler delegates to specialized trap functions for each proxy trap.
 */
export function createProxyHandler<T extends StoreState>(
  context: ProxyContext<T> & { sc: SubscriptionContext<T> }
) {
  const pc = new WeakMap<object, any>();
  const om = new WeakMap<object, OM>();

  const setPath = (raw: object, path: string) => {
    const m = om.get(raw);
    if (m) m.path = path;
    else om.set(raw, { path });
  };

  const rootKey = (obj: object, fallback = ""): string => {
    const path = om.get(obj)?.path;
    if (!path) return fallback;
    const dot = path.indexOf(".");
    return dot === -1 ? path : path.slice(0, dot);
  };

  /**
   * Bubble a nested mutation to whole-store / root-key subscribers (#72).
   * Always refreshes `pb` for the root key (array mutators / depth-1 deletes
   * replace the root signal via notifyParent) so later shallow COW notifies
   * see the nested change even with zero subscribers.
   *
   * When `alreadyBumped` is set, the caller bumped STORE_GEN before a nested
   * signal.write so trackingCallbacks dedupe against this notify wave.
   */
  function nrk(rk: string, alreadyBumped = false): void {
    const sc = context.sc;
    if (!sc) return;

    // Nested root for json() structural sharing. Accumulate when multiple
    // roots are dirtied so a later json() rebuilds each (not only the last).
    const prevNested = sc[STORE_NESTED];
    sc[STORE_NESTED] =
      prevNested && prevNested !== rk ? true : rk;

    // During batch, defer STORE_GEN bumps to the single flush (#90).
    if (isBatchingStore(sc)) {
      recordBatchNestedRoot(sc, rk);
      return;
    }
    if (sc[STORE_QUIET]) {
      if (!alreadyBumped) bumpStoreGen(sc);
      return;
    }

    if (!alreadyBumped) bumpStoreGen(sc);

    const prev = sc.pb.value;
    const cur = {
      ...(prev as object),
      [rk]: context.signals.get(rk)?.[0](),
    } as T;

    // 0-sub: still advance pb so a later subscriber / shallow write is correct.
    if (sc.active.size === 0) {
      sc.pb.value = cur;
      return;
    }

    notifySubscribersForProxySet(sc, rk, cur, prev);
  }

  function mr(
    value: any,
    np?: () => void,
    path?: string,
    _pr?: object | null
  ): any {
    const raw = getRawValue(value);

    if (
      typeof raw !== "object" ||
      raw === null ||
      (raw as any).__isProxy === true
    ) {
      return raw;
    }

    if (path && raw) setPath(raw, path);

    if (pc.has(raw)) {
      // Refresh path for moved/shared subtrees (#89 review).
      if (path) setPath(raw, path);
      return pc.get(raw);
    }

    if (!Array.isArray(raw)) {
      const proto = Object.getPrototypeOf(raw);
      if (proto && proto !== Object.prototype) return raw;
    }

    // Nested signals are lazy (#92): Map allocated on first tracked read only.
    let ns: Map<string | symbol, any> | undefined;

    const handler: ProxyHandler<any> = {
      get(target, prop, _receiver) {
        if (prop === "__isProxy") return true;
        if (prop === "__raw") return target;

        if (
          Array.isArray(target) &&
          typeof prop === "string" &&
          arrayMutatorMethods.includes(prop)
        ) {
          const fn = target[prop as any];
          return function (...args: any[]) {
            const rawArgs = args.map(getRawValue);
            if (process.env.NODE_ENV !== "production") {
              const parentPath = om.get(target)?.path || "state";
              for (let i = 0; i < rawArgs.length; i++) {
                if (
                  prop === "splice" &&
                  i < 2 &&
                  typeof rawArgs[i] === "number"
                ) {
                  continue;
                }
                checkStoreStateSerializable(
                  rawArgs[i],
                  `${parentPath}[]`
                );
              }
            }
            const result = fn.apply(target, rawArgs);
            // Mutators skip the set trap — refresh observed length before wipe.
            ns?.get("length")?.[1](target.length);
            ns = undefined;
            const sc = context.sc;
            const meta = om.get(target);
            const rk = rootKey(target);
            // Bump before root signal.write so __gen dedupes nrk notify.
            const canNotify = sc && !isBatchingStore(sc) && !sc[STORE_QUIET];
            if (canNotify) bumpStoreGen(sc);
            if (rk && meta?.path.includes(".")) {
              if (canNotify) nrk(rk, true);
              else nrk(rk);
            } else if (np) {
              np();
              if (rk) {
                if (canNotify) nrk(rk, true);
                else nrk(rk);
              }
            }
            return result;
          };
        }

        // #92: untracked reads skip signal allocation (deep-write hot path).
        let sig = ns?.get(prop);
        let val: any;
        if (sig) val = sig[0]();
        else if (cs !== null) {
          sig = createSignal(
            prop in target ? getRawValue(target[prop as any]) : undefined
          );
          (ns || (ns = new Map())).set(prop, sig);
          val = sig[0]();
        } else val = target[prop as any];

        if (isComputed(val)) return (val as any).call(context.inst);

        const parentPath = om.get(target)?.path;
        const childPath = parentPath
          ? `${parentPath}.${String(prop)}`
          : String(prop);
        return mr(
          val,
          () => {
            const s = ns?.get(prop);
            if (s) s[1](shallowClone(s[0]()));
          },
          childPath,
          target
        );
      },
      set(target, prop, newValue, _receiver) {
        const key = String(prop);

        // Nested computed: register, then fall through so the nested signal
        // is written (readers/markDirty see the new definition) (#120).
        if (isComputed(newValue)) {
          const parentPath = om.get(target)?.path;
          const nestedPath = parentPath ? `${parentPath}.${key}` : key;
          if (context.inst) {
            registerComputedDefinition(context.inst, nestedPath, newValue);
          }
        }

        const nv = getRawValue(newValue);

        if (process.env.NODE_ENV !== "production") {
          const parentPath = om.get(target)?.path;
          checkStoreStateSerializable(
            nv,
            parentPath ? `${parentPath}.${key}` : key
          );
        }

        // #92: never allocate signals on write; update only if observed.
        const ex = ns?.get(prop);
        const cur = ex ? ex[0]() : target[prop as any];
        Reflect.set(target, prop, nv);
        if (!Object.is(cur, nv)) {
          const sc = context.sc;
          const rk = rootKey(target, key);
          const canNotify = sc && !isBatchingStore(sc) && !sc[STORE_QUIET];
          // Bump before nested signal.write so __gen dedupes the nrk wave.
          if (canNotify) bumpStoreGen(sc);
          if (ex) ex[1](nv);
          if (canNotify) nrk(rk, true);
          else nrk(rk);
        }
        return true;
      },
      deleteProperty(target, prop) {
        if (Reflect.deleteProperty(target, prop)) {
          ns?.delete(prop);
          const meta = om.get(target);
          const rk = rootKey(target);
          if (rk && meta?.path.includes(".")) nrk(rk);
          else if (np) {
            np();
            if (rk) nrk(rk);
          }
          return true;
        }
        return false;
      },
      has(target, prop) {
        if (prop === "__isProxy" || prop === "__raw") return true;
        return Reflect.has(target, prop);
      },
      getOwnPropertyDescriptor(target, prop) {
        const d = Reflect.getOwnPropertyDescriptor(target, prop);
        if (d) d.configurable = true;
        return d;
      },
    };

    const proxy = new Proxy(raw, handler);
    pc.set(raw, proxy);
    return proxy;
  }

  const xc = {
    ...context,
    proxiedCache: pc,
    makeReactive: mr,
    inst: context.inst || {},
  };

  return {
    get: (target: T, prop: string | symbol, receiver: any) => {
      xc.inst = receiver;
      return getTrap(xc, target, prop, receiver);
    },

    set: (target: T, prop: string | symbol, value: any, receiver: any) => {
      xc.inst = receiver;
      return setTrap(xc, target, prop, value, receiver);
    },

    deleteProperty: (target: T, prop: string | symbol) => {
      return deletePropertyTrap(xc, target, prop);
    },

    has: (target: T, prop: string | symbol) => {
      return hasTrap(xc, target, prop);
    },

    ownKeys: (target: T) => {
      return ownKeysTrap(xc, target);
    },

    getOwnPropertyDescriptor: (target: T, prop: string | symbol) => {
      return getOwnPropertyDescriptorTrap(xc, target, prop);
    },
  };
}
