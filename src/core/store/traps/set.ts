import { StoreState } from "../types";
import { createSignal, untracked } from "../signal";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchActive, recordBatchChange } from "../../batch";
import { ExtendedProxyContext, getRawValue } from "./helpers";
import { registerComputedDefinition } from "../../computed-hooks";
import { checkStoreStateSerializable } from "../serializable";
import {
  STORE_SNAP,
  STORE_QUIET,
  bumpStoreGen,
  enterStoreWrite,
  exitStoreWrite,
  rebindLostSubs,
} from "../store-meta";

// The set trap implementation
export function setTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  value: any,
  _receiver: any
): boolean {
  const {
    signals,
    ck,
    pb,
    inst,
    sc,
  } = context;

  const key = String(prop);
  let valueActuallyChanged = false;
  const rawNewValue = getRawValue(value);

  // Dev-only: warn about non-serializable assignments (computed() is allowed).
  // Skip reserved store API methods attached onto the proxy after creation.
  if (
    process.env.NODE_ENV !== "production" &&
    !isComputed(value) &&
    key !== "batch" &&
    key !== "beginBatch" &&
    key !== "commitBatch"
  ) {
    checkStoreStateSerializable(rawNewValue, key);
  }

  // Check if we're in a batch operation
  if (isBatchActive()) {
    // For computed properties, we need to remember that this was a set operation on a computed
    if (ck.has(key)) {
      // If it's a settable computed, record it for the batch
      const computedDefinition = Reflect.get(target, prop, _receiver);
      if (
        isComputed(computedDefinition) &&
        typeof (computedDefinition as any).set === "function"
      ) {
        // Record the computed property change but don't call the setter yet
        recordBatchChange(key, rawNewValue, sc);
        return true;
      } else {
        // Non-settable computed (or misconfigured) during batch — reject the set
        return false;
      }
    } else {
      // For regular properties, just record the change
      recordBatchChange(key, rawNewValue, sc);

      // Update the signal and target for accurate reads during the batch, but don't notify
      let signal = signals.get(key);
      let wrote = false;
      if (!signal) {
        // New property being added to the store
        bumpStoreGen(sc);
        signal = createSignal(rawNewValue);
        signals.set(key, signal);
        Reflect.set(target, prop, rawNewValue);
        wrote = true;
      } else {
        // Existing / tombstoned property — revive and update without notify
        const wasDeleted = !!(signal[0] as any).__del;
        if (wasDeleted) {
          delete (signal[0] as any).__del;
          (signal[0] as any).N = 1;
        }
        const existing = signal;
        const currentValue = untracked(() => existing[0]());
        if (wasDeleted || !Object.is(currentValue, rawNewValue)) {
          bumpStoreGen(sc);
          existing[1](rawNewValue); // Update signal with raw value
          Reflect.set(target, prop, rawNewValue); // Update target with raw value
          wrote = true;
        }
      }

      // Own-store `._j` trackers stay off signal.subscribers; queue them so a
      // foreign store's batch flush still notifies this store's subscribers.
      if (wrote) queueStoreTrackersForKey(sc, key);

      return true;
    }
  }

  const prevQuiet = sc[STORE_QUIET];
  let genBumped = false;
  const prevWrite = enterStoreWrite(sc);

  try {
    if (isBatchActive()) {
      sc[STORE_QUIET] = true;
    }

    // Normal (non-batch) property setting logic
    if (ck.has(key)) {
      // If the new value is also a computed function, allow replacement
      // This supports history restoration and user re-defining computed properties
      if (isComputed(value)) {
        // Replace the computed definition
        Reflect.set(target, prop, value);
        // Re-register the computed definition for history
        registerComputedDefinition(inst, key, value);
        valueActuallyChanged = true;
      } else {
        // Try to use as settable computed
        const computedDefinition = Reflect.get(target, prop, _receiver);
        if (
          isComputed(computedDefinition) &&
          typeof (computedDefinition as any).set === "function"
        ) {
          const stateBeforeComputedSet = getState_impl(
            // Get raw state
            signals,
            ck,
            inst
          );
          // Pass rawNewValue to the setter
          (computedDefinition as any).set.call(inst, rawNewValue); // Settable computed handles its own reactivity propagation.
          // It might change multiple underlying signals.

          // No stateAfterComputedSet variable needed here, valueActuallyChanged handles notification trigger
          valueActuallyChanged = true;
          pb.value = stateBeforeComputedSet;
        } else {
          // Non-settable computed with a non-computed value — reject the set
          return false;
        }
      }
    } else {
      // Not a computed property (or not a settable one)
      const stateBeforeUpdate = getState_impl(
        signals,
        ck,
        inst
      );
      pb.value = stateBeforeUpdate; // Capture state before this potential change for this key

      let signal = signals.get(key);
      if (!signal) {
        // New property being added to the store
        signal = createSignal(rawNewValue);
        signals.set(key, signal);
        Reflect.set(target, prop, rawNewValue); // Set raw value on target (initialState clone)
        valueActuallyChanged = true;
        // Rebind computeds that tracked this key before it was deleted.
        rebindLostSubs(sc, key, signal[0] as any);
      } else {
        // Existing property (including tombstoned-after-delete — revive it)
        const wasDeleted = !!(signal[0] as any).__del;
        if (wasDeleted) {
          delete (signal[0] as any).__del;
          (signal[0] as any).N = 1;
        }
        const existing = signal;
        const currentSignalValue = untracked(() => existing[0]());
        if (wasDeleted || !Object.is(currentSignalValue, rawNewValue)) {
          // Bump before signal.write so trackingCallbacks delivered from the
          // write share STORE_GEN with notifySubscribersForProxySet (one notify).
          bumpStoreGen(sc);
          genBumped = true;
          existing[1](rawNewValue); // Updates value + computed markDirty first
          Reflect.set(target, prop, rawNewValue); // Ensure raw target also has raw value
          valueActuallyChanged = true;
        } else {
          // Value is the same, but ensure raw target is also up-to-date
          // (e.g. if it held a proxy before due to direct initialState modification)
          Reflect.set(target, prop, rawNewValue);
          // valueActuallyChanged remains false
        }
      }

      // If the assigned value was a computed function, track it.
      if (isComputed(value)) {
        // original value, not rawNewValue
        ck.add(key);
        Reflect.set(target, prop, value); // Store the computed function itself on the target
        
        // Register the computed value for history restoration
        // Store the entire ComputedValue so it can be re-applied after time-travel
        registerComputedDefinition(inst, key, value);
      }
    }

    // Invalidate json() even when nobody is subscribed (skip if already bumped).
    // Store `._j` trackers are deferred via `.__pc` and flushed once in notify.
    if (valueActuallyChanged && !genBumped) bumpStoreGen(sc);

    // Notify store subscribers AFTER signal.write so computed markDirty has run.
    if (
      valueActuallyChanged &&
      !sc[STORE_QUIET] &&
      !isBatchActive()
    ) {
      const currentState = getState_impl(
        signals,
        ck,
        inst
      );

      try {
        notifySubscribersForProxySet(
          sc,
          key,
          currentState,
          pb.value
        );
      } finally {
        // Close the notify wave so a follow-up write's pre-bump markDirty
        // cascade is not __gen-deduped against this delivery.
        bumpStoreGen(sc);
        sc[STORE_SNAP] = null;
      }

      pb.value = currentState;
    }

    return true; // Indicate success
  } finally {
    exitStoreWrite(prevWrite);
    if (isBatchActive()) {
      sc[STORE_QUIET] = prevQuiet;
    }
  }
}
