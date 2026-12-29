"use client";

import { useMemo } from "react";
import { Folder } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { displayPath, folderDepth, inTreeOrder } from "@/lib/library-paths";
import type { LibraryFolderView } from "@/types";

const ROOT = "root";

interface FolderSelectProps {
  folders: LibraryFolderView[];
  /** Null means the top level */
  value: string | null;
  onChange: (folderId: string | null) => void;
  disabled?: boolean;
  /** Folders that can't be chosen. Null is the top level. */
  isOptionDisabled?: (folderId: string | null) => boolean;
  /** Goes before the chosen folder's path */
  pathLabel?: string;
}

/** Chooses which folder files go to. */
export function FolderSelect({
  folders,
  value,
  onChange,
  disabled,
  isOptionDisabled = () => false,
  pathLabel = "Uploading to",
}: FolderSelectProps) {
  const ordered = useMemo(() => inTreeOrder(folders), [folders]);
  const selected = folders.find((folder) => folder.id === value);

  return (
    <div>
      <Label htmlFor="folder">Folder</Label>
      <Select
        value={value ?? ROOT}
        onValueChange={(next) => onChange(next === ROOT ? null : next)}
        disabled={disabled}
      >
        <SelectTrigger id="folder" className="mt-2">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72 max-w-[calc(100vw-2rem)]">
          <SelectItem value={ROOT} disabled={isOptionDisabled(null)}>
            Library
          </SelectItem>
          {ordered.map((folder) => (
            <SelectItem
              key={folder.id}
              value={folder.id}
              disabled={isOptionDisabled(folder.id)}
              style={{
                paddingLeft: `${0.5 + Math.min(folderDepth(folder.path), 8)}rem`,
              }}
            >
              {folder.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-neutral-600">
        <Folder aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="min-w-0 break-words">
          {pathLabel}: {displayPath(selected?.path)}
        </span>
      </p>
    </div>
  );
}
