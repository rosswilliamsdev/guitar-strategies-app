"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TeacherSelect } from "@/components/stores/teacher-select";
import { useApiAction } from "@/hooks/use-api-action";

interface StoreSummary {
  id: string;
  name: string;
  isActive: boolean;
  studentCount: number;
  members: {
    teacherId: string;
    name: string;
    email: string;
    role: "OWNER" | "TEACHER";
    status: "ACTIVE" | "LEAVING";
    isActive: boolean;
  }[];
}

type OpenDialog =
  | { type: "create" }
  | { type: "owner" | "deactivate"; store: StoreSummary };

/** Platform owner's list of stores. */
export function ManageStores({ stores }: { stores: StoreSummary[] }) {
  const { run, pending, error, clearError } = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [newOwnerId, setNewOwnerId] = useState("");

  const show = (next: OpenDialog | null) => {
    clearError();
    setNewOwnerId("");
    setDialog(next);
  };
  const onOpenChange = (open: boolean) => !open && show(null);

  const createStore = async () => {
    const result = await run("/api/admin/stores", {
      body: { name, ownerEmail },
      success: `${name} was created`,
    });
    if (!result) return;
    setName("");
    setOwnerEmail("");
    show(null);
  };

  const updateStore = async (store: StoreSummary, body: object, success: string) => {
    if (await run(`/api/admin/stores/${store.id}`, { method: "PATCH", body, success })) {
      show(null);
    }
  };

  const target = dialog && "store" in dialog ? dialog.store : null;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Manage Stores</h1>
          <p className="mt-1 text-muted-foreground">
            Create stores and choose who owns them
          </p>
        </div>
        <Button onClick={() => show({ type: "create" })}>Create store</Button>
      </div>

      {stores.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">No stores yet.</Card>
      )}
      <ul className="grid gap-4 lg:grid-cols-2">
        {stores.map((store) => {
          const owner = store.members.find((member) => member.role === "OWNER");
          return (
            <li key={store.id}>
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{store.name}</h2>
                  <Badge variant="outline">
                    {store.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="mt-1 break-words text-sm text-muted-foreground">
                  Owner: {owner ? `${owner.name} (${owner.email})` : "None"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Teachers: {store.members.length} · Store students:{" "}
                  {store.studentCount}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => show({ type: "owner", store })}
                  >
                    Change owner
                  </Button>
                  {store.isActive ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => show({ type: "deactivate", store })}
                    >
                      Deactivate
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() =>
                        updateStore(store, { isActive: true }, `${store.name} is active`)
                      }
                    >
                      Reactivate
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={dialog?.type === "create"}
        onOpenChange={onOpenChange}
        title="Create store"
        description="The owner needs an existing teacher account. This doesn't give them platform admin access."
        confirmLabel="Create store"
        pending={pending}
        error={error}
        onConfirm={createStore}
      >
        <div>
          <Label htmlFor="store-name">Store name</Label>
          <Input
            id="store-name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="owner-email">Owner&apos;s email</Label>
          <Input
            id="owner-email"
            type="email"
            required
            value={ownerEmail}
            onChange={(event) => setOwnerEmail(event.target.value)}
            className="mt-1"
          />
        </div>
      </ConfirmDialog>

      {target && (
        <>
          <ConfirmDialog
            open={dialog?.type === "owner"}
            onOpenChange={onOpenChange}
            title={`Change the owner of ${target.name}`}
            description="The current owner stays in the store as a teacher."
            confirmLabel="Change owner"
            pending={pending}
            disabled={!newOwnerId}
            error={error}
            onConfirm={() =>
              updateStore(target, { ownerTeacherId: newOwnerId }, "Store owner changed")
            }
          >
            <TeacherSelect
              label="New owner"
              value={newOwnerId}
              onChange={setNewOwnerId}
              teachers={target.members.filter(
                (member) =>
                  member.role === "TEACHER" &&
                  member.status === "ACTIVE" &&
                  member.isActive,
              )}
              emptyMessage="No other active teachers in this store."
            />
          </ConfirmDialog>
          <ConfirmDialog
            open={dialog?.type === "deactivate"}
            onOpenChange={onOpenChange}
            title={`Deactivate ${target.name}?`}
            description="The owner loses access to the store pages. Its teachers keep teaching and billing their students as before."
            confirmLabel="Deactivate store"
            destructive
            pending={pending}
            error={error}
            onConfirm={() =>
              updateStore(target, { isActive: false }, `${target.name} was deactivated`)
            }
          />
        </>
      )}
    </div>
  );
}
