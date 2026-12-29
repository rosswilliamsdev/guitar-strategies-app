/**
 * @fileoverview Library folders. Every change to them goes through here, because
 * a folder's stored path has to match the names of the folders above it.
 */

import type { LibraryItem, Prisma } from "@prisma/client";
import type { Session } from "next-auth";
import { prisma } from "@/lib/db";
import { compareNames, isWithin, joinPath } from "@/lib/library-paths";
import { RouteError } from "@/lib/route-error";
import type { LibraryFileView, LibraryFolderView } from "@/types";

type Tx = Pick<
  typeof prisma,
  "libraryFolder" | "libraryItem" | "$queryRaw" | "$executeRaw"
>;

/** Postgres can't index a value much longer than this */
const MAX_PATH_BYTES = 2000;

/**
 * Whose library the user sees: a teacher's own, or their current teacher's for a
 * student. That is read from the database because students can change teachers.
 */
export async function getLibraryTeacherId(
  user: Session["user"],
): Promise<string | null> {
  if (user.role === "TEACHER") return user.teacherProfile?.id ?? null;
  if (user.role !== "STUDENT") return null;
  const student = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { teacherId: true },
  });
  return student?.teacherId ?? null;
}

/** All of a teacher's folders, by name, with what each one contains. */
export async function getLibraryFolders(
  teacherId: string,
): Promise<LibraryFolderView[]> {
  const folders = await prisma.libraryFolder.findMany({
    where: { teacherId },
    select: {
      id: true,
      name: true,
      parentId: true,
      path: true,
      _count: { select: { files: true, children: true } },
    },
  });
  return folders
    .map(({ _count, ...folder }) => {
      const below = folders.filter(
        (other) => other.id !== folder.id && isWithin(other.path, folder.path),
      );
      return {
        ...folder,
        fileCount: _count.files,
        childCount: _count.children,
        totalFolders: below.length,
        totalFiles: below.reduce((sum, f) => sum + f._count.files, _count.files),
      };
    })
    .sort((a, b) => compareNames(a.name, b.name));
}

/** Leaves out fileUrl: files are opened through a signed link instead. */
function toLibraryFile(
  item: LibraryItem & { folder: { path: string } | null },
): LibraryFileView {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    fileName: item.fileName,
    fileSize: item.fileSize,
    category: item.category,
    instrument: item.instrument,
    folderId: item.folderId,
    folderPath: item.folder?.path ?? null,
  };
}

/**
 * The files directly in a folder, by title. A null folder means the top level,
 * and leaving it out means the whole library.
 */
export async function getLibraryFiles(
  teacherId: string,
  folderId?: string | null,
): Promise<LibraryFileView[]> {
  const items = await prisma.libraryItem.findMany({
    where: { teacherId, folderId },
    include: { folder: { select: { path: true } } },
  });
  return items
    .map(toLibraryFile)
    .sort((a, b) => compareNames(a.title, b.title));
}

/** Searches the whole library, whatever folder the files are in. */
export async function searchLibrary(
  teacherId: string,
  query: string,
): Promise<LibraryFileView[]> {
  // Prisma passes these through to LIKE, where they are special characters
  const contains = query.replace(/[\\%_]/g, "\\$&");
  const matches = { contains, mode: "insensitive" as const };
  const items = await prisma.libraryItem.findMany({
    where: {
      teacherId,
      OR: [{ title: matches }, { description: matches }, { tags: matches }],
    },
    include: { folder: { select: { path: true } } },
  });

  const term = query.toLowerCase();
  const rank = (item: LibraryItem) => {
    const title = item.title.toLowerCase();
    if (title.startsWith(term)) return 0;
    if (title.includes(term)) return 1;
    return item.description?.toLowerCase().includes(term) ? 2 : 3;
  };
  return items
    .sort((a, b) => rank(a) - rank(b) || compareNames(a.title, b.title))
    .map(toLibraryFile);
}

/** Loads a folder, or explains why this teacher can't use it. */
export async function getOwnFolder(
  teacherId: string,
  folderId: string,
  tx: Tx = prisma,
) {
  const folder = await tx.libraryFolder.findUnique({ where: { id: folderId } });
  if (!folder) throw new RouteError(404, "Folder not found");
  if (folder.teacherId !== teacherId) {
    throw new RouteError(403, "You don't have permission to use this folder");
  }
  return folder;
}

/**
 * Makes a teacher's folder changes wait for each other until the transaction
 * ends. Otherwise a folder created while its parent is being renamed would keep
 * the parent's old name in its path.
 */
async function lockFolders(tx: Tx, teacherId: string) {
  await tx.$queryRaw`
    SELECT "id" FROM "TeacherProfile" WHERE "id" = ${teacherId}
    FOR NO KEY UPDATE`;
}

async function assertPathIsFree(
  tx: Tx,
  teacherId: string,
  path: string,
  name: string,
) {
  const existing = await tx.libraryFolder.findUnique({
    where: { teacherId_path: { teacherId, path } },
    select: { id: true },
  });
  if (existing) {
    throw new RouteError(409, `A folder named "${name}" already exists here`);
  }
}

function assertPathFits(path: string) {
  if (Buffer.byteLength(path) > MAX_PATH_BYTES) {
    throw new RouteError(
      400,
      "This folder is nested too deeply. Use shorter names or fewer levels.",
    );
  }
}

export async function createFolder(
  teacherId: string,
  { name, parentId }: { name: string; parentId?: string | null },
) {
  return prisma.$transaction(async (tx) => {
    await lockFolders(tx, teacherId);
    const parent = parentId
      ? await getOwnFolder(teacherId, parentId, tx)
      : null;
    const path = joinPath(parent?.path ?? "", name);
    assertPathFits(path);
    await assertPathIsFree(tx, teacherId, path, name);
    return tx.libraryFolder.create({
      data: { teacherId, name, parentId: parent?.id ?? null, path },
    });
  });
}

/**
 * Finds or creates nested folders, for uploading a folder from a computer.
 * Folders that are already there are reused. Returns an id for each path.
 */
export async function ensureFolders(
  teacherId: string,
  { parentId, paths }: { parentId?: string | null; paths: string[][] },
): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    await lockFolders(tx, teacherId);
    const parent = parentId
      ? await getOwnFolder(teacherId, parentId, tx)
      : null;
    const rootPath = parent?.path ?? "";
    const pathOf = (names: string[]) => names.reduce(joinPath, rootPath);

    const existing = await tx.libraryFolder.findMany({
      where: { teacherId },
      select: { id: true, path: true },
    });
    const ids = new Map(existing.map(({ id, path }) => [path, id]));

    // One level at a time, because a folder needs its parent's id
    const levels = Math.max(...paths.map((names) => names.length));
    for (let level = 1; level <= levels; level++) {
      const missing = new Map<string, Prisma.LibraryFolderCreateManyInput>();
      for (const names of paths) {
        if (names.length < level) continue;
        const path = pathOf(names.slice(0, level));
        if (ids.has(path)) continue;
        assertPathFits(path);
        missing.set(path, {
          teacherId,
          name: names[level - 1],
          path,
          parentId:
            level === 1
              ? (parent?.id ?? null)
              : ids.get(pathOf(names.slice(0, level - 1))),
        });
      }
      if (missing.size === 0) continue;
      const created = await tx.libraryFolder.createManyAndReturn({
        data: [...missing.values()],
        select: { id: true, path: true },
      });
      for (const { id, path } of created) ids.set(path, id);
    }
    return paths.map((names) => ids.get(pathOf(names))!);
  });
}

/**
 * Changes a folder's path, and the start of the path of every folder below it.
 * `allPaths` is every path in the library. The caller holds the lock.
 */
async function changePath(
  tx: Tx,
  teacherId: string,
  allPaths: string[],
  { oldPath, newPath, name }: { oldPath: string; newPath: string; name: string },
) {
  await assertPathIsFree(tx, teacherId, newPath, name);
  for (const path of allPaths) {
    if (isWithin(path, oldPath)) {
      assertPathFits(newPath + path.slice(oldPath.length));
    }
  }
  // Compares exact text: with LIKE, "_" or "%" in a name would be a wildcard
  await tx.$executeRaw`
    UPDATE "LibraryFolder"
    SET "path" = ${newPath}::text || substr("path", length(${oldPath}::text) + 1)
    WHERE "teacherId" = ${teacherId}
      AND ("path" = ${oldPath}::text
        OR left("path", length(${oldPath}::text) + 1) = ${oldPath}::text || '/')`;
}

export async function renameFolder(
  teacherId: string,
  folderId: string,
  name: string,
) {
  return prisma.$transaction(async (tx) => {
    await lockFolders(tx, teacherId);
    const folder = await getOwnFolder(teacherId, folderId, tx);
    if (folder.name === name) return folder;

    const oldPath = folder.path;
    const newPath = joinPath(oldPath.slice(0, oldPath.lastIndexOf("/")), name);
    const all = await tx.libraryFolder.findMany({
      where: { teacherId },
      select: { path: true },
    });
    await changePath(tx, teacherId, all.map(({ path }) => path), {
      oldPath,
      newPath,
      name,
    });
    return tx.libraryFolder.update({ where: { id: folderId }, data: { name } });
  });
}

/**
 * Moves folders, with everything inside them, and files into a folder. A null
 * target is the top level. If anything can't be moved, nothing is.
 */
export async function moveLibraryItems(
  teacherId: string,
  {
    folderIds,
    fileIds,
    targetId,
  }: { folderIds: string[]; fileIds: string[]; targetId: string | null },
) {
  await prisma.$transaction(async (tx) => {
    await lockFolders(tx, teacherId);
    const target = targetId
      ? await getOwnFolder(teacherId, targetId, tx)
      : null;

    if (folderIds.length > 0) {
      const all = await tx.libraryFolder.findMany({
        where: { teacherId },
        select: { id: true, name: true, parentId: true, path: true },
      });
      const allPaths = all.map(({ path }) => path);
      const chosen = all.filter(({ id }) => folderIds.includes(id));
      if (chosen.length !== new Set(folderIds).size) {
        throw new RouteError(404, "Folder not found. Refresh and try again.");
      }
      for (const folder of chosen) {
        if (target && isWithin(target.path, folder.path)) {
          throw new RouteError(400, "A folder can't be moved into itself");
        }
        // Already there, or moves along with a chosen folder above it
        if (
          folder.parentId === targetId ||
          chosen.some(
            (other) => other !== folder && isWithin(folder.path, other.path),
          )
        ) {
          continue;
        }
        await changePath(tx, teacherId, allPaths, {
          oldPath: folder.path,
          newPath: joinPath(target?.path ?? "", folder.name),
          name: folder.name,
        });
        await tx.libraryFolder.update({
          where: { id: folder.id },
          data: { parentId: targetId },
        });
      }
    }

    if (fileIds.length > 0) {
      const { count } = await tx.libraryItem.updateMany({
        where: { id: { in: fileIds }, teacherId },
        data: { folderId: targetId },
      });
      if (count !== new Set(fileIds).size) {
        throw new RouteError(404, "File not found. Refresh and try again.");
      }
    }
  });
}

/**
 * Deletes folders and the folders inside them. Their files are kept: the
 * database moves them to the top level (onDelete: SetNull).
 */
export async function deleteFolders(teacherId: string, folderIds: string[]) {
  return prisma.$transaction(async (tx) => {
    await lockFolders(tx, teacherId);
    const all = await tx.libraryFolder.findMany({
      where: { teacherId },
      select: { id: true, path: true },
    });
    const chosen = all.filter((folder) => folderIds.includes(folder.id));
    if (chosen.length !== new Set(folderIds).size) {
      throw new RouteError(404, "Folder not found. Refresh and try again.");
    }

    const ids = all
      .filter((folder) =>
        chosen.some(({ path }) => isWithin(folder.path, path)),
      )
      .map((folder) => folder.id);
    const filesMoved = await tx.libraryItem.count({
      where: { folderId: { in: ids } },
    });
    await tx.libraryFolder.deleteMany({ where: { id: { in: ids } } });
    return { foldersDeleted: ids.length, filesMoved };
  });
}
