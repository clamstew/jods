import { useEffect, useState } from "react";
import { json, onUpdate } from "jods";

/** Renders again when the store changes. */
export function useStore<T extends object>(data: T): T {
  const [now, setNow] = useState<T>(() => json(data) as T);
  // onUpdate also calls back once right away, so no change is missed.
  useEffect(() => onUpdate(data, () => setNow(json(data) as T)), [data]);
  return now;
}
