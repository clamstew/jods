/**
 * Shared access to React for the `jods/react` entry.
 *
 * React is a static import (left external by the build). A runtime
 * `require("react")` breaks in ESM: Vite 5-7 leave it in production bundles
 * and Node has no `require` there. Do not import this from the main entry.
 *
 * `useJods` imports `useSyncExternalStore` directly from `"react"` (React 18+).
 */
import * as React from "react";

// Types for React hooks we need
type SetStateAction<S> = S | ((prevState: S) => S);
type Dispatch<A> = (value: A) => void;
type UseStateHook = <S>(
  initialState: S | (() => S)
) => [S, Dispatch<SetStateAction<S>>];
type UseEffectHook = (
  effect: () => void | (() => void),
  deps?: ReadonlyArray<any>
) => void;
type UseMemoHook = <T>(
  factory: () => T,
  deps: ReadonlyArray<any> | undefined
) => T;
type UseRefHook = <T>(initialValue: T) => { current: T };

/**
 * Gets the host app's React.
 * @returns The React module namespace
 */
export function getReact(): any {
  return React;
}

/**
 * Gets React's useState hook
 * @returns The useState hook
 */
export function getUseState(): UseStateHook {
  return getReact().useState;
}

/**
 * Gets React's useEffect hook
 * @returns The useEffect hook
 */
export function getUseEffect(): UseEffectHook {
  return getReact().useEffect;
}

/**
 * Gets React's useMemo hook
 * @returns The useMemo hook
 */
export function getUseMemo(): UseMemoHook {
  return getReact().useMemo;
}

/**
 * Gets React's useRef hook
 * @returns The useRef hook
 */
export function getUseRef(): UseRefHook {
  return getReact().useRef;
}

/**
 * Gets the basic React hooks needed for a component
 * @returns Object containing common React hooks
 */
export function getBasicHooks() {
  return {
    useState: getUseState(),
    useEffect: getUseEffect(),
    useMemo: getUseMemo(),
    useRef: getUseRef(),
  };
}
