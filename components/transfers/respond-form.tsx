"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useApiAction } from "@/hooks/use-api-action";

interface RespondFormProps {
  /** API route that takes { token, action } */
  url: string;
  token: string;
  acceptLabel: string;
  successMessage: string;
  /** Where to go after accepting */
  acceptedPath: string;
}

export function RespondForm({
  url,
  token,
  acceptLabel,
  successMessage,
  acceptedPath,
}: RespondFormProps) {
  const router = useRouter();
  const { run, pending, error } = useApiAction();

  const respond = async (action: "accept" | "decline") => {
    const result = await run(url, {
      body: { token, action },
      success: action === "accept" ? successMessage : "Declined",
    });
    if (result) router.push(action === "accept" ? acceptedPath : "/dashboard");
  };

  return (
    <div className="mt-6">
      {error && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => respond("accept")}>
          {acceptLabel}
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => respond("decline")}
        >
          Decline
        </Button>
      </div>
    </div>
  );
}
