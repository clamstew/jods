import { StoreState } from "../types";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, STORE_QUIET } from "../store-meta";

// The deleteProperty trap implementation
export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const {
    signals,
    ck,
    pb,
    inst,
    sc,
  } = context;

  const key = String(prop);

  if (signals.has(key) || ck.has(key)) {
    const stateBeforeDelete = getState_impl(
      signals,
      ck,
      inst
    );

    signals.delete(key);
    ck.delete(key);

    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      // Ignore errors deleting from raw target
    }

    bumpStoreGen(sc);

    if (!sc[STORE_QUIET]) {
      const currentState = getState_impl(
        signals,
        ck,
        inst
      );
      notifySubscribersForProxySet(
        sc,
        key,
        currentState,
        stateBeforeDelete
      );
      pb.value = { ...currentState };
    }
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
