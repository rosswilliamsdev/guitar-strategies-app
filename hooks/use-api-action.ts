"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";

interface ActionOptions<T> {
  method?: "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** Toast shown on success */
  success?: string | ((data: T) => string);
}

/**
 * Calls an API route, then refreshes the page's server data. Resolves to null
 * after a failure, which is reported in a toast and in `error`.
 */
export function useApiAction() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T = unknown>(
    url: string,
    { method = "POST", body, success }: ActionOptions<T> = {},
  ): Promise<{ data: T } | null> {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || "Something went wrong. Please try again.");
      }
      const data = result?.data as T;
      if (success) {
        toast.success(typeof success === "function" ? success(data) : success);
      }
      router.refresh();
      return { data };
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Something went wrong. Please try again.";
      setError(message);
      toast.error(message);
      return null;
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error, clearError: () => setError(null) };
}
