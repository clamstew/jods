import { useEffect, useState } from "react";
import { useAnimationState } from "../AnimationPauseControl";

/** True when nothing should move: the visitor's system or the pause button says so. */
export function useStillPicture(): boolean {
  const { isPaused } = useAnimationState();
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return isPaused || reduced;
}
