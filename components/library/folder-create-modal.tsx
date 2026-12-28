"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApiAction } from "@/hooks/use-api-action";
import { displayPath } from "@/lib/library-paths";
import type { LibraryFolder, LibraryFolderView } from "@/types";

interface FolderNameModalProps {
  /** The folder to rename. Leave it out to create one. */
  folder?: LibraryFolderView;
  /** Where to create the new folder. Null means the top level. */
  parent: LibraryFolderView | null;
  onClose: () => void;
}

/** Asks for a folder's name, to create or rename it. Render it while open. */
export function FolderNameModal({ folder, parent, onClose }: FolderNameModalProps) {
  const [open, setOpen] = useState(true);
  const [name, setName] = useState(folder?.name ?? "");
  const { run, pending, error, clearError } = useApiAction();

  const close = () => {
    setOpen(false);
    // Let the dialog animate out and return focus before it goes away
    setTimeout(onClose, 200);
  };

  const save = async () => {
    const saved = folder
      ? await run<LibraryFolder>(`/api/library/folders/${folder.id}`, {
          method: "PATCH",
          body: { name },
          success: "Folder renamed",
        })
      : await run<LibraryFolder>("/api/library/folders", {
          body: { name, parentId: parent?.id ?? null },
          success: "Folder created",
        });
    if (saved) close();
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && close()}
      title={folder ? "Rename Folder" : "New Folder"}
      description={
        folder
          ? `Choose a new name for "${folder.name}".`
          : `The folder will be created in ${displayPath(parent?.path)}.`
      }
      confirmLabel={folder ? "Rename" : "Create Folder"}
      pending={pending}
      disabled={!name.trim()}
      error={error}
      onConfirm={save}
    >
      <div className="space-y-2">
        <Label htmlFor="folder-name">Folder name</Label>
        <Input
          id="folder-name"
          value={name}
          maxLength={100}
          autoComplete="off"
          placeholder="Songs, Exercises, Reference…"
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value);
            clearError();
          }}
        />
      </div>
    </ConfirmDialog>
  );
}
