import React, { useEffect, useState, createContext, useContext } from "react";

// Create a context for animation state
export const AnimationContext = createContext({
  isPaused: false,
  toggleAnimation: () => {},
});

// Custom hook to use animation state
export const useAnimationState = () => useContext(AnimationContext);

const KEY = "jods-animations-paused";
const REDUCED = "(prefers-reduced-motion: reduce)";

/** What the visitor chose with the button. Older versions also saved "false" when nobody had chosen. */
function savedChoice(): "paused" | "playing" | undefined {
  const saved = localStorage.getItem(KEY);
  if (saved === "true") return "paused";
  if (saved === "playing") return "playing";
  return undefined;
}

/** True when the visitor's system or the pause button says that nothing should move. */
export function wantsStill(): boolean {
  return window.matchMedia(REDUCED).matches || savedChoice() === "paused";
}

export function AnimationProvider({ children }) {
  const [isPaused, setIsPaused] = useState(false);

  const toggleAnimation = () => {
    // Saved before the page renders again, so wantsStill() is right from then on.
    localStorage.setItem(KEY, isPaused ? "playing" : "true");
    setIsPaused(!isPaused);
  };

  useEffect(() => {
    document.documentElement.classList.toggle("animations-paused", isPaused);
  }, [isPaused]);

  // The saved choice first, then the setting of the system
  useEffect(() => {
    const query = window.matchMedia(REDUCED);
    const update = () => {
      const choice = savedChoice();
      if (choice === "paused" || (query.matches && !choice)) setIsPaused(true);
    };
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
