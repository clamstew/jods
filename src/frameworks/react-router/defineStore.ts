/* eslint-disable @typescript-eslint/no-unused-vars */
import { j } from "./index"; // Import j from React Router index instead of directly from utils
/* eslint-enable @typescript-eslint/no-unused-vars */
import { store, json, type StoreData, type StoreState } from "../../index";
import { freshStore, isServer, ownKey, serverStore } from "../requestScope";

type StoreConfig<T extends StoreState> = {
  name: string;
  schema: any; // Use any for schema type to handle j.ZodType
  defaults: T;
  handlers?: {
    [key: string]: (ctx: {
      current: T;
      form: FormData;
      request: Request;
    }) => Promise<T> | T;
  };
  loader?: (ctx: { request: Request }) => Promise<T>;
};

export function defineStore<T extends StoreState>(config: StoreConfig<T>) {
  // Create a jods store with signals instead of simple state variable.
  // Dev-only serializability checks run inside store() for defaults and
  // again on later proxy assignments (see checkStoreStateSerializable).
  const server = isServer();
  const jodsStore = server
    ? serverStore<T>(`the "${config.name}" store`)
    : store(config.defaults);

  // The state one loader or action call works on
  const load = async (request: Request, always?: boolean) => {
    const target = server ? freshStore(config.defaults) : jodsStore;
    if (config.loader && (server || always))
      Object.assign(target, await config.loader({ request }));
    return target;
  };

  return {
    ...config,
    store: jodsStore,
    getState: () => json(jodsStore),
    setState: (newState: T) => {
      // Update store properties to trigger proper signals
      Object.assign(jodsStore, newState);
    },
    loader: async ({ request }: { request: Request }) => {
      return {
        [config.name]: json(await load(request, true)),
        ...(server && { [ownKey(config.name)]: 1 }),
      } as { [name: string]: StoreData<T> };
    },
    action: async ({ request }: { request: Request }) => {
      const form = await request.formData();
      const handlerName = form.get("_jods_handler") as string;
      if (!handlerName || !config.handlers?.[handlerName]) {
        throw new Error(`Invalid handler: ${handlerName}`);
      }

      try {
        // On the server this runs the loader first, so `current` is the state
        // of the user who sent the form
        const target = await load(request);
        const updated = await config.handlers[handlerName]({
          current: json(target) as T,
          form,
          request,
        });

        // Using the schema from config to validate data
        const validated = config.schema.parse(updated);

        // Update store with validated data
        Object.assign(target, validated);

        return { [config.name]: json(target) };
      } catch (error) {
        // If validation fails, rethrow the error
        throw error;
      }
    },
  };
}
