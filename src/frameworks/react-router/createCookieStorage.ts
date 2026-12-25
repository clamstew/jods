import type { Cookie } from "react-router";
import type { PersistStorage } from "../../persist/types";
import { debug } from "../../utils/debug";

interface CookieStorageOptions {
  /**
   * React Router Cookie instance
   * @see https://reactrouter.com/api/utils/createCookie
   */
  cookie: Cookie;

  /**
   * Current request - used for reading cookie value
   */
  request?: Request;

  /**
   * Limits for cookie storage to avoid browser limits
   */
  limits?: {
    /** Max cookie value length in bytes (default: 4000) */
    maxBytes?: number;
  };
}

/**
 * Creates a React Router-compatible cookie storage adapter.
 * This adapter needs to be created per-request since cookies are tied to request/response.
 *
 * @example
 * ```ts
 * // Create a cookie
 * const userCookie = createCookie("user-prefs", {
 *   maxAge: 60 * 60 * 24 * 7, // 1 week
 *   secure: process.env.NODE_ENV === "production",
 *   httpOnly: true,
 * });
 *
 * // In a loader function
 * export async function loader({ request }) {
 *   const cookieStorage = createCookieStorage({
 *     cookie: userCookie,
 *     request
 *   });
 *
 *   // Load from cookie
 *   const state = await getPersisted(cookieStorage);
 *
 *   return json({ state });
 * }
 *
 * // In an action function
 * export async function action({ request }) {
 *   const formData = await request.formData();
 *   const values = Object.fromEntries(formData);
 *
 *   const cookieStorage = createCookieStorage({
 *     cookie: userCookie,
 *     request,
 *   });
 *
 *   // Persist to cookie
 *   await persist(cookieStorage, userStore);
 *
 *   // Create response with cookie
 *   const headers = new Headers();
 *   await cookieStorage.commitToHeaders(headers);
 *
 *   return redirect("/account", { headers });
 * }
 * ```
 */
export function createCookieStorage(
  options: CookieStorageOptions
): PersistStorage & {
  commitToHeaders: (headers: Headers) => Promise<void>;
  commitToResponse: (response: Response) => Promise<Response>;
} {
  const { cookie, request } = options;
  const maxBytes = options.limits?.maxBytes ?? 4000;
  const KEYS = "jods-keys:"; // KEYS: prefix for a cookie that holds several persist keys
  let bag: { map: Record<string, string>; legacy: string | null } | undefined; // bag: keys in this cookie
  let pending: string | null | undefined; // pending: value to write, or undefined if nothing changed

  debug.log("persist", "Creating React Router cookie storage adapter");

  const read = (parsed: unknown) => {
    const empty = { map: {} as Record<string, string>, legacy: null as string | null };
    if (parsed == null || parsed === "") return empty;
    const text = typeof parsed === "string" ? parsed : JSON.stringify(parsed);
    if (text.startsWith(KEYS)) {
      try {
        const map = JSON.parse(text.slice(KEYS.length));
        if (map && typeof map === "object" && !Array.isArray(map))
          return { map: map as Record<string, string>, legacy: null };
      } catch {
        // a stored string that only looks like the prefix
      }
    }
    return { map: {}, legacy: text };
  };

  const encode = (map: Record<string, string>) =>
    Object.keys(map).length ? KEYS + JSON.stringify(map) : null;

  const load = async () => {
    if (bag) return bag;
    if (!request) return (bag = { map: {}, legacy: null });
    bag = read(await cookie.parse(request.headers.get("Cookie") || ""));
    return bag;
  };

  const commitValue = async () =>
    pending === undefined || pending === null
      ? cookie.serialize(null)
      : cookie.serialize(pending);

  return {
    async getItem(key: string): Promise<string | null> {
      if (!request && !bag) {
        debug.warn("persist", "No request provided to cookie storage adapter");
        return null;
      }

      const current = await load();
      if (Object.hasOwn(current.map, key)) {
        debug.log("persist", `Retrieved value from cookie for key: ${key}`);
        return current.map[key];
      }
      // Cookies written before keys were stored still answer any key
      if (current.legacy != null && !Object.keys(current.map).length) {
        debug.log("persist", `Retrieved value from cookie for key: ${key}`);
        return current.legacy;
      }
      return null;
    },

    async setItem(key: string, value: string): Promise<void> {
      const current = await load();
      current.legacy = null;
      current.map[key] = value;
      pending = encode(current.map);
      if (pending && pending.length > maxBytes) {
        debug.warn(
          "persist",
          `Cookie value exceeds size limit of ${maxBytes} bytes (${pending.length} bytes). Data may be truncated.`
        );
      }
      debug.log("persist", `Set pending cookie value for key: ${key}`);
    },

    async removeItem(key: string): Promise<void> {
      const current = await load();
      if (current.legacy != null && !Object.keys(current.map).length) {
        current.legacy = null;
        pending = null;
      } else {
        delete current.map[key];
        pending = encode(current.map);
      }
      debug.log("persist", `Removed pending cookie value for key: ${key}`);
    },

    async commitToHeaders(headers: Headers): Promise<void> {
      headers.append("Set-Cookie", await commitValue());
      debug.log("persist", "Committed cookie value to headers");
    },

    async commitToResponse(response: Response): Promise<Response> {
      const newResponse = new Response(response.body, response);
      newResponse.headers.append("Set-Cookie", await commitValue());
      debug.log("persist", "Committed cookie value to response");
      return newResponse;
    },
  };
}
