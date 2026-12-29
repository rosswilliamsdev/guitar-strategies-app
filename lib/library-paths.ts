/**
 * @fileoverview Folder paths and ordering for the library. Safe to use in the
 * browser. A path lists folder names from the top level down: "/Songs/Blues".
 */

import type { LibraryFileView, LibraryFolderView } from "@/types";

const LIBRARY_ROOT_NAME = "Library";

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
export const compareNames = collator.compare;

/** The path of a folder called `name`. The top level's own path is "". */
export function joinPath(parentPath: string, name: string): string {
  return `${parentPath}/${name}`;
}

const pathNames = (path: string) => path.split("/").filter(Boolean);

/** 1 for a folder at the top level, 2 for a folder inside it, and so on. */
export const folderDepth = (path: string) => pathNames(path).length;

/** "/Songs/Blues" as "Library / Songs / Blues" */
export function displayPath(path: string | null | undefined): string {
  return [LIBRARY_ROOT_NAME, ...pathNames(path ?? "")].join(" / ");
}

/** True when `path` is the folder itself or anything below it. */
export function isWithin(path: string, folderPath: string): boolean {
  return path === folderPath || path.startsWith(`${folderPath}/`);
}

/** Whether moving these into a folder is possible and would change anything. */
export function canMoveTo(
  target: Pick<LibraryFolderView, "id" | "path"> | null,
  items: {
    folders: Pick<LibraryFolderView, "parentId" | "path">[];
    files: Pick<LibraryFileView, "folderId">[];
  },
): boolean {
  const targetId = target?.id ?? null;
  if (target && items.folders.some(({ path }) => isWithin(target.path, path))) {
    return false;
  }
  return (
    items.folders.some(({ parentId }) => parentId !== targetId) ||
    items.files.some(({ folderId }) => folderId !== targetId)
  );
}

/** The folder and everything above it, from the top level down. */
export function folderTrail<
  T extends Pick<LibraryFolderView, "id" | "parentId">,
>(folders: T[], folderId: string | null): T[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const trail: T[] = [];
  let current = folderId ? byId.get(folderId) : undefined;
  while (current) {
    trail.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return trail;
}

/** Every folder, each one followed by the folders inside it, for a picker. */
export function inTreeOrder<
  T extends Pick<LibraryFolderView, "id" | "parentId" | "name">,
>(folders: T[]): T[] {
  const children = new Map<string | null, T[]>();
  for (const folder of folders) {
    const siblings = children.get(folder.parentId);
    if (siblings) siblings.push(folder);
    else children.set(folder.parentId, [folder]);
  }
  const visit = (parentId: string | null): T[] =>
    (children.get(parentId) ?? [])
      .sort((a, b) => compareNames(a.name, b.name))
      .flatMap((folder) => [folder, ...visit(folder.id)]);
  return visit(null);
}
