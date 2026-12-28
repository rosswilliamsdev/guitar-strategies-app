"use client";

import { useRef, useState } from "react";

/**
 * Loads the already-invoiced lessons that a transfer would cancel. `ready` stays
 * false until they've loaded, so nobody confirms before seeing the warning.
 */
export function useInvoicedLessons<T>() {
  const latest = useRef(0);
  const [lessons, setLessons] = useState<T[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async (url: string, init?: RequestInit) => {
    // An earlier request may still be running for a different selection
    const id = ++latest.current;
    setLessons([]);
    setReady(false);
    setLoadError(null);
    try {
      const response = await fetch(url, { cache: "no-store", ...init });
      const result = await response.json().catch(() => null);
      if (id !== latest.current) return;
      if (response.ok && result) {
        setLessons(result.data.invoicedLessons);
        setReady(true);
        return;
      }
      setLoadError(result?.error ?? CHECK_FAILED);
    } catch {
      if (id === latest.current) setLoadError(CHECK_FAILED);
    }
  };

  return { lessons, ready, loadError, load };
}

const CHECK_FAILED =
  "Couldn't check for lessons that were already invoiced. Go back and try again.";
