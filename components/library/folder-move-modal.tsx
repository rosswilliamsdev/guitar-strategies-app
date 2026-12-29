"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { canMoveTo } from "@/lib/library-paths";
import type { LibraryFolderView } from "@/types";
import { FolderSelect } from "./folder-select";
import { count, recoverFocus } from "./library-config";
import type { LibraryMove, LibrarySelection } from "./use-library-move";

interface FolderMoveModalProps {
  items: LibrarySelection;
  folders: LibraryFolderView[];
  currentFolderId: string | null;
  libraryMove: LibraryMove;
  onClose: () => void;
}

/** Moves items without dragging, for touch and the keyboard. Render it while open. */
export function FolderMoveModal({
  items,
  folders,
  currentFolderId,
  libraryMove,
  onClose,
}: FolderMoveModalProps) {
  const [open, setOpen] = useState(true);
  const [targetId, setTargetId] = useState(currentFolderId);
  const { move, pending, error, clearError } = libraryMove;
  const total = items.folders.length + items.files.length;
  const canMove = (folderId: string | null) =>
    canMoveTo(folders.find(({ id }) => id === folderId) ?? null, items);

  const close = () => {
    setOpen(false);
    clearError();
    // Let the dialog animate out and return focus before it goes away
    setTimeout(() => {
      onClose();
      recoverFocus();
    }, 300);
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && close()}
      title={`Move ${count(total, "item")}`}
      description="Choose the folder to move to."
      confirmLabel="Move"
      pending={pending}
      disabled={!canMove(targetId)}
      error={error}
      onConfirm={async () => {
        if (await move(items, targetId)) close();
      }}
    >
      <FolderSelect
        folders={folders}
        value={targetId}
        onChange={(folderId) => {
          setTargetId(folderId);
          clearError();
        }}
        disabled={pending}
        isOptionDisabled={(folderId) => !canMove(folderId)}
        pathLabel="Moving to"
      />
    </ConfirmDialog>
  );
}
