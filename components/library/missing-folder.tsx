"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import type { LibraryFolderView } from "@/types";
import { folderUrl } from "./library-config";

const STORAGE_KEY = "library-folder-parents";

type Parents = Record<string, string | null>;

function readParents(): Parents {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

/** Remembers where folders are, in case one is deleted in another tab. */
export function rememberFolders(folders: LibraryFolderView[]) {
  try {
    const parents = readParents();
    for (const { id, parentId } of folders) parents[id] = parentId;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(parents));
  } catch {
    // Storage can be full or turned off: missing folders then lead to the top
  }
}

interface MissingFolderProps {
  folderId: string;
  existingIds: string[];
}

/** Leaves a folder that doesn't exist for the closest one above it that does. */
export function MissingFolder({ folderId, existingIds }: MissingFolderProps) {
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    const parents = readParents();
    const visited = new Set<string>();
    let target: string | null = folderId;
    while (target && !existingIds.includes(target) && !visited.has(target)) {
      visited.add(target);
      target = parents[target] ?? null;
    }
    toast.error("Folder not found");
    router.replace(
      folderUrl("/library", target && existingIds.includes(target) ? target : null),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave once
  }, [folderId]);

  return null;
}
