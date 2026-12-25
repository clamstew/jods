import { assign } from "../../../core/store/engine";

type StoreRegistry = Record<string, any>;

const storeRegistry: StoreRegistry = {};

export function registerStore(name: string, store: any) {
  storeRegistry[name] = store;
}

export function getStore(name: string) {
  return storeRegistry[name];
}

export function getAllStores() {
  return Object.values(storeRegistry);
}

/**
 * Clears the registry - for testing purposes only
 * @internal
 */
export function _clearRegistryForTesting() {
  Object.keys(storeRegistry).forEach((key) => {
    delete storeRegistry[key];
  });
}

/**
 * Gets the registry object with utility methods for interacting with stores
 */
export function getRegistry() {
  return {
    /**
     * Check if a store exists in the registry
     */
    has: (name: string) => name in storeRegistry,

    /**
     * Get a store from the registry
     */
    get: (name: string) => storeRegistry[name],

    /**
     * Update the state of a store in the registry
     */
    update: (name: string, newState: any) => {
      const store = storeRegistry[name];
      if (store) assign(store, newState || {});
    },

    /**
     * Get all registered stores
     */
    getAll: () => Object.values(storeRegistry),
  };
}
