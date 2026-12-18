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

/** Per-object version + parent + path (#92). Path is updated on cache hits
 * so moved/shared subtrees attribute nested writes to the current root (#89). */
type OM = { v: number; p: object | null; path: string };

/**
 * Creates the proxy handler for the store instance.
 * The handler delegates to specialized trap functions for each proxy trap.
 */
export function createProxyHandler<T extends StoreState>(
  context: ProxyContext<T> & { sc: SubscriptionContext<T> }
) {
  const pc = new WeakMap<object, any>();
  const om = new WeakMap<object, OM>();

  const bump = (obj: object) => {
    for (let m = om.get(obj); m; m = m.p ? om.get(m.p) : undefined) m.v++;
  };

  const setPath = (raw: object, path: string, parent: object | null) => {
    const m = om.get(raw);
    if (m) {
      m.path = path;
      m.p = parent;
    } else {
      om.set(raw, { v: 0, p: parent, path });
    }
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
   */
  function nrk(rk: string): void {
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
      bumpStoreGen(sc);
      return;
    }

    bumpStoreGen(sc);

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
    pr?: object | null
  ): any {
    const raw = getRawValue(value);

    if (
      typeof raw !== "object" ||
      raw === null ||
      (raw as any).__isProxy === true
    ) {
      return raw;
    }

    if (path && raw) setPath(raw, path, pr ?? null);

    if (pc.has(raw)) return pc.get(raw);

    if (!Array.isArray(raw)) {
      const proto = Object.getPrototypeOf(raw);
      if (proto && proto !== Object.prototype) return raw;
    }

    // Nested signals are lazy (#92): Map allocated on first tracked read only.
    let ns: Map<string | symbol, any> | undefined;
    const cp = new Map<string | symbol, any>();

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
            cp.clear();
            ns = undefined;
            bump(target);
            const meta = om.get(target);
            const rk = rootKey(target);
            if (rk && meta?.path.includes(".")) nrk(rk);
            else if (np) {
              np();
              if (rk) nrk(rk);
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
        // Cache hit: still refresh path for moved/shared subtrees (#89 review).
        const hit = cp.get(prop);
        if (hit && hit.__raw === val) {
          if (val && typeof val === "object") setPath(val, childPath, target);
          return hit;
        }
        const child = mr(
          val,
          () => {
            const s = ns?.get(prop);
            if (s) s[1](shallowClone(s[0]()));
          },
          childPath,
          target
        );
        if (child && child.__raw) cp.set(prop, child);
        return child;
      },
      set(target, prop, newValue, _receiver) {
        const key = String(prop);

        if (isComputed(newValue)) {
          const parentPath = om.get(target)?.path;
          const nestedPath = parentPath ? `${parentPath}.${key}` : key;
          if (context.inst) {
            registerComputedDefinition(context.inst, nestedPath, newValue);
          }
          Reflect.set(target, prop, newValue);
          return true;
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
          if (ex) ex[1](nv);
          cp.delete(prop);
          bump(target);
          nrk(rootKey(target, key));
        }
        return true;
      },
      deleteProperty(target, prop) {
        if (Reflect.deleteProperty(target, prop)) {
          ns?.delete(prop);
          cp.delete(prop);
          bump(target);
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
