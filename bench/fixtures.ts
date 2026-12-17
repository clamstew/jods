/**
 * Shared fixtures for cross-library benchmarks.
 * Keep the shape identical so each library sees the same starting data.
 */

export type NestedState = {
  id: string;
  count: number;
  label: string;
  flags: { active: boolean; dirty: boolean; archived: boolean };
  profile: {
    name: string;
    email: string;
    prefs: {
      theme: "light" | "dark";
      locale: string;
      nested: {
        depth: number;
        path: string[];
        meta: { version: number; tags: string[] };
      };
    };
  };
  items: Array<{ id: number; value: string; score: number }>;
};

/** Medium nested object used for store creation / deep-write benches. */
export function createNestedState(): NestedState {
  return {
    id: "bench-store",
    count: 0,
    label: "initial",
    flags: { active: true, dirty: false, archived: false },
    profile: {
      name: "Ada Lovelace",
      email: "ada@example.com",
      prefs: {
        theme: "light",
        locale: "en-US",
        nested: {
          depth: 3,
          path: ["root", "profile", "prefs"],
          meta: { version: 1, tags: ["a", "b", "c"] },
        },
      },
    },
    items: Array.from({ length: 50 }, (_, i) => ({
      id: i,
      value: `item-${i}`,
      score: i * 1.5,
    })),
  };
}
