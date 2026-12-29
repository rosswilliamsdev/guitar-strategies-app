"use client";

import { useEffect, useState } from "react";

/**
 * The current time, updated every minute. It's null on the server and during
 * the first render, so that both produce the same page.
 */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return now;
}
