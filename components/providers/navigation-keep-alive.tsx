"use client";

import { useEffect, useReducer } from "react";

const INTERVAL_MS = 1000;

/**
 * Works around a bug in the React version inside Next.js 15, where a page
 * change or refresh sometimes loads but never appears, so a click seems to do
 * nothing. Any state update frees it, so make a trivial one every second.
 *
 * Remove this after upgrading to a Next.js version with React's fix:
 * https://github.com/react/react/issues/37805
 */
export function NavigationKeepAlive() {
  const [, update] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    const timer = setInterval(update, INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  return null;
}
