import React, { useEffect, useState, createContext, useContext } from "react";
import { safeStorage } from "./safeStorage";

// Create a context for animation state
export const AnimationContext = createContext({
  isPaused: false,
  toggleAnimation: () => {},
});

// Custom hook to use animation state
export const useAnimationState = () => useContext(AnimationContext);

const KEY = "jods-animations-paused";
const REDUCED = "(prefers-reduced-motion: reduce)";

/** The choice on this page, also when the browser saves nothing. */
let chosen: string | undefined;

/** What the visitor chose with the button. Older versions also saved "false" when nobody had chosen. */
function savedChoice(): "paused" | "playing" | undefined {
  const saved = chosen ?? safeStorage.getItem(KEY);
  if (saved === "true") return "paused";
  if (saved === "playing") return "playing";
  return undefined;
}

/** Should nothing move? The pause button decides. Until it is used, the visitor's system does. */
export function wantsStill(): boolean {
  const choice = savedChoice();
  return choice ? choice === "paused" : window.matchMedia(REDUCED).matches;
}

export function AnimationProvider({ children }) {
  const [isPaused, setIsPaused] = useState(false);

  const toggleAnimation = () => {
    // Saved before the page renders again, so wantsStill() is right from then on.
    chosen = isPaused ? "playing" : "true";
    safeStorage.setItem(KEY, chosen);
    setIsPaused(!isPaused);
  };

  useEffect(() => {
    // Not a class: Docusaurus writes its own list of classes over it on docs pages.
    document.documentElement.toggleAttribute("data-animations-paused", isPaused);
  }, [isPaused]);

  useEffect(() => {
    const query = window.matchMedia(REDUCED);
    const update = () => setIsPaused(wantsStill());
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <AnimationContext.Provider value={{ isPaused, toggleAnimation }}>
      {children}
    </AnimationContext.Provider>
  );
}

// The global animation control button is not needed
// as we'll use the control button in the footer
export default function AnimationPauseControl(): React.ReactElement | null {
  return null;
}
