import { useState, type DragEvent } from "react";
import { useApiAction } from "@/hooks/use-api-action";
import { canMoveTo } from "@/lib/library-paths";
import type { LibraryFileView, LibraryFolderView } from "@/types";
import { count } from "./library-config";

export interface LibrarySelection {
  folders: LibraryFolderView[];
  files: LibraryFileView[];
}

/** Marks a drag as ours, unlike a file dragged in from the desktop */
const DRAG_TYPE = "application/x-library-items";

/** Moves files and folders, by drag and drop or from the Move dialog. */
export function useLibraryMove(folders: LibraryFolderView[]) {
  const { run, pending, error, clearError } = useApiAction();
  const [dragged, setDragged] = useState<LibrarySelection | null>(null);
  /** Undefined when the pointer isn't over a folder. Null is the top level. */
  const [overId, setOverId] = useState<string | null>();

  const findFolder = (id: string | null) =>
    folders.find((folder) => folder.id === id) ?? null;

  const move = async (items: LibrarySelection, targetId: string | null) => {
    const total = items.folders.length + items.files.length;
    const moved = await run("/api/library/move", {
      body: {
        folderIds: items.folders.map(({ id }) => id),
        fileIds: items.files.map(({ id }) => id),
        targetId,
      },
      success: `Moved ${count(total, "item")} to ${findFolder(targetId)?.name ?? "Library"}`,
    });
    return moved !== null;
  };

  const startDrag = (event: DragEvent, items: LibrarySelection) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(DRAG_TYPE, "");
    setDragged(items);
  };

  const endDrag = () => {
    setDragged(null);
    setOverId(undefined);
  };

  /** Props for an element that stands for a folder and accepts drops. */
  const dropTarget = (targetId: string | null) => {
    if (!dragged || !canMoveTo(findFolder(targetId), dragged)) return {};
    const isOurs = (event: DragEvent) =>
      event.dataTransfer.types.includes(DRAG_TYPE);
    return {
      "data-drop-target": overId === targetId ? "over" : "ready",
      onDragOver: (event: DragEvent) => {
        if (!isOurs(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setOverId(targetId);
      },
      onDragLeave: (event: DragEvent) => {
        // Also fires when moving onto something inside the element
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
          return;
        }
        setOverId((current) => (current === targetId ? undefined : current));
      },
      onDrop: (event: DragEvent) => {
        if (!isOurs(event)) return;
        event.preventDefault();
        endDrag();
        void move(dragged, targetId);
      },
    };
  };

  return {
    move,
    pending,
    error,
    clearError,
    dragged,
    startDrag,
    endDrag,
    dropTarget,
  };
}

export type LibraryMove = ReturnType<typeof useLibraryMove>;
