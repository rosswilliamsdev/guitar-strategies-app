"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  Pencil,
  Folder,
  FolderInput,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { ActionMenu, type MenuPosition } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { compareNames } from "@/lib/library-paths";
import type { LibraryFileView, LibraryFolderView } from "@/types";
import {
  categoryConfig,
  contentsHeadingProps,
  count,
  fileExtension,
  instrumentLabel,
  recoverFocus,
} from "./library-config";
import { LibraryDeleteModal } from "./library-delete-modal";
import type { LibraryMove, LibrarySelection } from "./use-library-move";

interface LibraryListProps {
  folders: LibraryFolderView[];
  files: LibraryFileView[];
  /** False for students, who can only look and download */
  canManage: boolean;
  libraryMove: LibraryMove;
  /** Asks where to move these */
  onMove: (items: LibrarySelection) => void;
  onOpenFolder: (folderId: string) => void;
  onRenameFolder: (folder: LibraryFolderView) => void;
  onPreview: (file: LibraryFileView) => void;
  onDownload: (file: LibraryFileView) => Promise<void>;
}

type SortColumn = "name" | "fileType" | "instrument";

const LONG_PRESS_MS = 500;

const sortValue: Record<SortColumn, (file: LibraryFileView) => string> = {
  name: (file) => file.title,
  fileType: (file) => fileExtension(file.fileName),
  instrument: (file) => instrumentLabel(file.instrument),
};

/** The folders and files in one place, with Finder-style selection. */
export function LibraryList({
  folders,
  files,
  canManage,
  libraryMove,
  onMove,
  onOpenFolder,
  onRenameFolder,
  onPreview,
  onDownload,
}: LibraryListProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortColumn, setSortColumn] = useState<SortColumn>("name");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<MenuPosition | null>(null);
  const [dragEnd, setDragEnd] = useState<MenuPosition | null>(null);
  const [menu, setMenu] = useState<{
    folder: LibraryFolderView;
    position: MenuPosition;
  } | null>(null);
  const [toDelete, setToDelete] = useState<LibrarySelection>({
    folders: [],
    files: [],
  });
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragLabelRef = useRef<HTMLDivElement>(null);
  const isTouch = useRef(false);
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null);
  const skipNextClick = useRef(false);

  const rows = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    const sortedFolders = [...folders].sort(
      (a, b) =>
        compareNames(a.name, b.name) * (sortColumn === "name" ? direction : 1),
    );
    const sortedFiles = [...files].sort(
      (a, b) =>
        compareNames(sortValue[sortColumn](a), sortValue[sortColumn](b)) *
          direction || compareNames(a.title, b.title),
    );
    return [
      ...sortedFolders.map((folder) => ({ id: folder.id, folder, file: null })),
      ...sortedFiles.map((file) => ({ id: file.id, folder: null, file })),
    ];
  }, [folders, files, sortColumn, sortDirection]);
  type Row = (typeof rows)[number];

  // Ignores rows that a refresh or a filter has since removed
  const selected = rows.filter((row) => selectedIds.includes(row.id));
  const selectedFolders = selected.flatMap(({ folder }) => folder ?? []);
  const selectedFiles = selected.flatMap(({ file }) => file ?? []);

  const open = (row: Row) =>
    row.folder ? onOpenFolder(row.folder.id) : onPreview(row.file);

  const toggle = (id: string) =>
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((other) => other !== id)
        : [...previous, id],
    );

  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  const handleRowClick = (row: Row, event: React.MouseEvent) => {
    if (skipNextClick.current) {
      skipNextClick.current = false;
      return;
    }
    if (isDragging) return;

    // The keyboard and screen readers click without a pointer
    if (event.detail === 0) return open(row);
    if (isTouch.current && row.folder) return open(row);

    if (event.metaKey || event.ctrlKey) {
      toggle(row.id);
    } else if (event.shiftKey && selected.length > 0) {
      const current = rows.findIndex(({ id }) => id === row.id);
      const anchor = rows.findIndex(({ id }) => id === selected[0].id);
      const range = rows
        .slice(Math.min(current, anchor), Math.max(current, anchor) + 1)
        .map(({ id }) => id);
      setSelectedIds((previous) => [...new Set([...previous, ...range])]);
    } else {
      setSelectedIds([row.id]);
    }
  };

  // A long press opens the folder menu, because iOS has no contextmenu event
  const cancelLongPress = () => {
    if (longPress.current) clearTimeout(longPress.current.timer);
    longPress.current = null;
  };
  useEffect(() => cancelLongPress, []);

  const handleRowPointerDown = (row: Row, event: React.PointerEvent) => {
    skipNextClick.current = false;
    cancelLongPress();
    if (!isTouch.current || !canManage || !row.folder) return;
    const { folder } = row;
    const { clientX: x, clientY: y } = event;
    const timer = window.setTimeout(() => {
      skipNextClick.current = true;
      setMenu({ folder, position: { x, y } });
    }, LONG_PRESS_MS);
    longPress.current = { timer, x, y };
  };

  const handleRowPointerMove = (event: React.PointerEvent) => {
    const start = longPress.current;
    if (
      start &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10
    ) {
      cancelLongPress();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const names = [
      ...(containerRef.current?.querySelectorAll<HTMLElement>("[data-open]") ??
        []),
    ];
    const current = names.findIndex((name) => name === document.activeElement);
    if (current === -1) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      names[current + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
    } else if (event.key === " ") {
      event.preventDefault();
      toggle(rows[current].id);
    }
  };

  const handleMouseDown = (event: React.MouseEvent) => {
    if (event.button !== 0) return;
    // Clear selection if not holding Cmd/Ctrl and clicking on empty space
    const target = event.target as HTMLElement;
    if (!target.closest("[data-item-id]") && !event.metaKey && !event.ctrlKey) {
      setSelectedIds([]);
    }

    // Dragging a name or a selected row moves it. Elsewhere, it selects.
    if (isTouch.current || target.closest("[draggable=true]")) return;
    setDragStart({ x: event.clientX, y: event.clientY });
    setDragEnd({ x: event.clientX, y: event.clientY });
  };

  // As in Finder, dragging a selected row takes the whole selection with it
  const handleDragStart = (row: Row, event: React.DragEvent) => {
    const rowsToMove = selectedIds.includes(row.id) ? selected : [row];
    cancelLongPress();
    setSelectedIds(rowsToMove.map(({ id }) => id));
    if (dragLabelRef.current) {
      dragLabelRef.current.textContent =
        rowsToMove.length > 1
          ? count(rowsToMove.length, "item")
          : (row.folder?.name ?? row.file?.title ?? "");
      event.dataTransfer.setDragImage(dragLabelRef.current, -12, -12);
    }
    libraryMove.startDrag(event, {
      folders: rowsToMove.flatMap(({ folder }) => folder ?? []),
      files: rowsToMove.flatMap(({ file }) => file ?? []),
    });
  };

  const handleMouseMove = useCallback(
    (event: MouseEvent) => {
      if (!dragStart) return;
      const distance = Math.hypot(
        event.clientX - dragStart.x,
        event.clientY - dragStart.y,
      );
      // Start dragging if mouse has moved more than 5 pixels
      if (distance > 5 && !isDragging) setIsDragging(true);
      if (!isDragging || !containerRef.current) return;

      setDragEnd({ x: event.clientX, y: event.clientY });
      const left = Math.min(dragStart.x, event.clientX);
      const right = Math.max(dragStart.x, event.clientX);
      const top = Math.min(dragStart.y, event.clientY);
      const bottom = Math.max(dragStart.y, event.clientY);

      const ids: string[] = [];
      containerRef.current
        .querySelectorAll<HTMLElement>("[data-item-id]")
        .forEach((element) => {
          const rect = element.getBoundingClientRect();
          if (
            rect.left < right &&
            rect.right > left &&
            rect.top < bottom &&
            rect.bottom > top &&
            element.dataset.itemId
          ) {
            ids.push(element.dataset.itemId);
          }
        });
      setSelectedIds(ids);
    },
    [isDragging, dragStart],
  );

  const handleMouseUp = useCallback(() => {
    // Small delay to let drag selection complete before allowing clicks
    setTimeout(() => {
      setIsDragging(false);
      setDragStart(null);
      setDragEnd(null);
    }, 50);
  }, []);

  // Add event listeners for drag selection
  useEffect(() => {
    if (!dragStart) return;
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [dragStart, handleMouseMove, handleMouseUp]);

  const handleBulkDownload = async () => {
    for (const file of selectedFiles) {
      await onDownload(file);
      // Small delay between downloads to avoid overwhelming the browser
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    setSelectedIds([]);
  };

  const askToDelete = (target: LibrarySelection) => {
    setToDelete(target);
    setIsDeleteOpen(true);
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    const requests = toDelete.files.map((file) =>
      fetch(`/api/library/${file.id}`, { method: "DELETE" }),
    );
    if (toDelete.folders.length > 0) {
      requests.push(
        fetch("/api/library/folders", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: toDelete.folders.map(({ id }) => id) }),
        }),
      );
    }
    const results = await Promise.allSettled(requests);
    const failed = results.some(
      (result) => result.status === "rejected" || !result.value.ok,
    );
    if (failed) {
      toast.error(
        "Some items couldn't be deleted",
        "Check what's left and try again.",
      );
    } else {
      toast.success("Deleted");
    }
    setIsDeleting(false);
    setIsDeleteOpen(false);
    setSelectedIds([]);
    router.refresh();
    // Once the dialog has closed. The button that opened it is gone.
    setTimeout(recoverFocus, 300);
  };

  const sortButton = (column: SortColumn, label: string) => (
    <button
      type="button"
      className="flex w-full items-center justify-between text-left hover:text-foreground transition-colors"
      onClick={() => handleSort(column)}
    >
      {label}
      {sortColumn === column &&
        (sortDirection === "asc" ? (
          <ChevronUp aria-label="sorted ascending" className="h-3 w-3" />
        ) : (
          <ChevronDown aria-label="sorted descending" className="h-3 w-3" />
        ))}
    </button>
  );

  const containerRect = containerRef.current?.getBoundingClientRect();

  return (
    <div className="space-y-4">
      <div className="flex min-h-8 flex-wrap items-center gap-4">
        <h2
          {...contentsHeadingProps}
          className="text-lg font-semibold text-foreground outline-none"
        >
          {folders.length > 0 && `${count(folders.length, "folder")}, `}
          {count(files.length, "file")}
        </h2>
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span role="status" className="text-sm text-muted-foreground">
              {selected.length} selected
            </span>
            {selectedFiles.length > 0 && (
              <Button variant="secondary" size="sm" onClick={handleBulkDownload}>
                <Download />
                Download
              </Button>
            )}
            {canManage && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  onMove({ folders: selectedFolders, files: selectedFiles })
                }
              >
                <FolderInput />
                Move
              </Button>
            )}
            {canManage && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() =>
                  askToDelete({ folders: selectedFolders, files: selectedFiles })
                }
              >
                <Trash2 />
                Delete
              </Button>
            )}
          </div>
        )}
      </div>

      <div
        ref={containerRef}
        className="relative min-h-96 select-none overflow-hidden rounded-lg border border-border bg-background"
        onPointerDownCapture={(event) => {
          isTouch.current = event.pointerType === "touch";
        }}
        onMouseDown={handleMouseDown}
        onKeyDown={handleKeyDown}
      >
        {/* Selection Rectangle */}
        {isDragging && dragStart && dragEnd && (
          <div
            className="pointer-events-none absolute z-10 border border-primary/40 bg-primary/20"
            style={{
              left: Math.min(dragStart.x, dragEnd.x) - (containerRect?.left ?? 0),
              top: Math.min(dragStart.y, dragEnd.y) - (containerRect?.top ?? 0),
              width: Math.abs(dragEnd.x - dragStart.x),
              height: Math.abs(dragEnd.y - dragStart.y),
            }}
          />
        )}

        {/* Table Header - Hidden on mobile */}
        <div className="hidden border-b border-border bg-muted/50 px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground md:flex">
          <div className="grid flex-1 grid-cols-8 gap-4">
            <div className="col-span-4">{sortButton("name", "Name")}</div>
            <div className="col-span-2">{sortButton("fileType", "File Type")}</div>
            <div className="col-span-2">{sortButton("instrument", "Instrument")}</div>
          </div>
          {canManage && <div className="w-10" />}
        </div>

        <ul className="divide-y divide-border">
          {rows.map((row, index) => {
            const { folder, file } = row;
            const isSelected = selectedIds.includes(row.id);
            const isMoving = !!libraryMove.dragged && isSelected;
            const name = folder ? folder.name : file.title;
            const contents = folder
              ? count(folder.childCount + folder.fileCount, "item")
              : null;
            const Icon = folder
              ? Folder
              : categoryConfig[file.category ?? "OTHER"].icon;

            return (
              <li
                key={row.id}
                data-item-id={row.id}
                draggable={canManage && isSelected}
                onDragStart={(event) => handleDragStart(row, event)}
                onDragEnd={libraryMove.endDrag}
                {...(folder && libraryMove.dropTarget(folder.id))}
                className={`flex cursor-pointer items-center px-4 py-3 transition-colors [-webkit-touch-callout:none] data-[drop-target=over]:bg-primary/20 data-[drop-target=over]:ring-2 data-[drop-target=over]:ring-inset data-[drop-target=over]:ring-primary ${isMoving ? "opacity-50" : ""} ${
                  isSelected
                    ? "border-l-2 border-l-primary bg-primary/10"
                    : index % 2 === 1
                      ? "bg-neutral-50/50 hover:bg-muted/30"
                      : "hover:bg-muted/30"
                }`}
                onClick={(event) => handleRowClick(row, event)}
                onDoubleClick={() => open(row)}
                onPointerDown={(event) => handleRowPointerDown(row, event)}
                onPointerMove={handleRowPointerMove}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(event) => {
                  if (!folder || !canManage) return;
                  event.preventDefault();
                  setMenu({
                    folder,
                    position: { x: event.clientX, y: event.clientY },
                  });
                }}
              >
                <div className="grid min-w-0 flex-1 items-center gap-4 md:grid-cols-8">
                  <div
                    draggable={canManage}
                    className="flex min-w-0 max-w-full items-center gap-3 justify-self-start md:col-span-4"
                  >
                    <div
                      className={`shrink-0 rounded p-1.5 ${folder ? "bg-turquoise-50" : "bg-muted"}`}
                    >
                      <Icon
                        aria-hidden
                        className={`h-4 w-4 ${folder ? "fill-turquoise-200 text-turquoise-700" : "text-muted-foreground"}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        data-open
                        title={name}
                        aria-label={`${folder ? `Folder: ${name}, ${contents}` : name}${isSelected ? ", selected" : ""}`}
                        className={`block max-w-full truncate rounded text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                          isSelected ? "text-primary" : "text-foreground"
                        }`}
                      >
                        {name}
                      </button>
                      {folder && (
                        <p className="text-xs text-muted-foreground">{contents}</p>
                      )}
                      {file && (
                        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground md:hidden">
                          <Badge className="border-neutral-200 bg-neutral-100 text-xs text-neutral-700">
                            {fileExtension(file.fileName)}
                          </Badge>
                          <span aria-hidden>•</span>
                          {instrumentLabel(file.instrument)}
                        </div>
                      )}
                      {file?.description && (
                        <p className="truncate text-xs text-muted-foreground">
                          {file.description}
                        </p>
                      )}
                    </div>
                  </div>
                  {file && (
                    <>
                      <div className="hidden md:col-span-2 md:block">
                        <Badge className="border-neutral-200 bg-neutral-100 text-xs text-neutral-700">
                          {fileExtension(file.fileName)}
                        </Badge>
                      </div>
                      <div className="hidden text-sm text-muted-foreground md:col-span-2 md:block">
                        {instrumentLabel(file.instrument)}
                      </div>
                    </>
                  )}
                </div>
                {canManage && (
                  <div className="flex w-10 shrink-0 justify-end">
                    {folder && (
                      <button
                        type="button"
                        aria-label={`Actions for ${folder.name}`}
                        aria-haspopup="menu"
                        // Keep these from also selecting or opening the row
                        onPointerDown={(event) => event.stopPropagation()}
                        onMouseDown={(event) => event.stopPropagation()}
                        onDoubleClick={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          const { left, bottom } =
                            event.currentTarget.getBoundingClientRect();
                          setMenu({ folder, position: { x: left, y: bottom } });
                        }}
                        className="-my-1.5 rounded p-3.5 hover:bg-neutral-200 md:my-0 md:p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {menu && (
        <ActionMenu
          label={`Actions for ${menu.folder.name}`}
          position={menu.position}
          onClose={() => setMenu(null)}
          items={[
            { label: "Open", icon: <Folder />, onSelect: () => onOpenFolder(menu.folder.id) },
            {
              label: "Move",
              icon: <FolderInput />,
              onSelect: () => onMove({ folders: [menu.folder], files: [] }),
            },
            { label: "Rename", icon: <Pencil />, onSelect: () => onRenameFolder(menu.folder) },
            {
              label: "Delete",
              icon: <Trash2 />,
              destructive: true,
              onSelect: () => askToDelete({ folders: [menu.folder], files: [] }),
            },
          ]}
        />
      )}

      {/* The browser takes a picture of this to show under the pointer */}
      <div
        ref={dragLabelRef}
        aria-hidden
        className="pointer-events-none fixed -left-[999px] top-0 max-w-64 truncate rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
      />

      <LibraryDeleteModal
        open={isDeleteOpen}
        folders={toDelete.folders}
        files={toDelete.files}
        pending={isDeleting}
        onConfirm={handleDelete}
        onClose={() => setIsDeleteOpen(false)}
      />
    </div>
  );
}
