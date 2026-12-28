"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RequestError } from "@/lib/lesson-save";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  // In state, so that each visitor gets their own cache when rendering on the server
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
              // Trying again won't fix a request that the server refused
              const refused =
                error instanceof RequestError &&
                error.status !== undefined &&
                error.status < 500;
              return !refused && failureCount < 2;
            },
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
