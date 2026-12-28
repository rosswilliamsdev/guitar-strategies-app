"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { LibraryFileView, LibraryFolderView } from "@/types";
import { count } from "./library-config";

interface LibraryDeleteModalProps {
  open: boolean;
  folders: LibraryFolderView[];
  files: LibraryFileView[];
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function LibraryDeleteModal({
  open,
  folders,
  files,
  pending,
  onConfirm,
  onClose,
}: LibraryDeleteModalProps) {
  const subfolders = folders.reduce((sum, f) => sum + f.totalFolders, 0);
  const movedFiles = folders.reduce((sum, f) => sum + f.totalFiles, 0);
  const selected = [
    folders.length > 0 && count(folders.length, "folder"),
    files.length > 0 && count(files.length, "file"),
  ]
    .filter(Boolean)
    .join(" and ");

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={`Delete ${selected}?`}
      description="This action cannot be undone."
      confirmLabel={`Delete ${selected}`}
      destructive
      pending={pending}
      onConfirm={onConfirm}
    >
      <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg bg-muted/50 p-3 text-sm">
        {[
          ...folders.map(({ id, name }) => ({ id, name })),
          ...files.map(({ id, title }) => ({ id, name: title })),
        ].map(({ id, name }) => (
          <li key={id} className="break-words">
            {name}
          </li>
        ))}
      </ul>
      {(subfolders > 0 || movedFiles > 0 || files.length > 0) && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {subfolders > 0 && (
            <li>{count(subfolders, "subfolder")} will also be deleted.</li>
          )}
          {movedFiles > 0 && (
            <li>
              {count(movedFiles, "file")} inside will be moved to the top level
              of your library.
            </li>
          )}
          {files.length > 0 && (
            <li>{count(files.length, "selected file")} will be permanently deleted.</li>
          )}
        </ul>
      )}
    </ConfirmDialog>
  );
}
