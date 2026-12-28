"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useApiAction } from "@/hooks/use-api-action";

interface ShareHistorySwitchProps {
  transferId: string;
  initialValue: boolean;
}

export function ShareHistorySwitch({
  transferId,
  initialValue,
}: ShareHistorySwitchProps) {
  const { run, pending } = useApiAction();
  const [shared, setShared] = useState(initialValue);
  const id = `share-${transferId}`;

  const change = async (sharesHistory: boolean) => {
    const result = await run(`/api/student-transfers/${transferId}`, {
      method: "PATCH",
      body: { sharesHistory },
      success: sharesHistory ? "Notes are now shared" : "Notes are now private",
    });
    if (result) setShared(sharesHistory);
  };

  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={shared} disabled={pending} onCheckedChange={change} />
      <Label htmlFor={id}>Share my lesson notes</Label>
    </div>
  );
}
