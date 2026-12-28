"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useApiAction } from "@/hooks/use-api-action";

interface StoreMembershipCardProps {
  storeName: string;
  role: "OWNER" | "TEACHER";
  status: "ACTIVE" | "LEAVING";
}

/** The teacher's store, on their settings page. */
export function StoreMembershipCard({
  storeName,
  role,
  status,
}: StoreMembershipCardProps) {
  const { run, pending, error } = useApiAction();
  const [open, setOpen] = useState(false);

  const leave = async () => {
    const result = await run("/api/store-membership/leave", {
      success: "The store owner can now finish your departure",
    });
    if (result) setOpen(false);
  };

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold">Your store</h2>
      <p className="mt-1 text-muted-foreground">
        {role === "OWNER"
          ? `You own ${storeName}. To leave, ask the platform owner to choose a new owner first.`
          : status === "LEAVING"
            ? `You're leaving ${storeName}. Keep teaching your store students until the owner has moved them to other teachers.`
            : `You teach at ${storeName}.`}
      </p>
      {role === "TEACHER" && status === "ACTIVE" && (
        <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>
          Leave store
        </Button>
      )}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Leave ${storeName}?`}
        description="The store owner will move your store students to other teachers, then finish your departure. You keep your private students and past records. You can't undo this yourself."
        confirmLabel="Leave store"
        destructive
        pending={pending}
        error={error}
        onConfirm={leave}
      />
    </Card>
  );
}
