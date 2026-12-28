import { revalidatePath } from "next/cache";
import {
  createFolder,
  deleteFolders,
  getLibraryFolders,
} from "@/lib/library-folders";
import { libraryReaderRoute, teacherRoute } from "@/lib/teacher-route";
import { createFolderSchema, deleteFoldersSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

/** Folders in `parentId` ("root" for the top level), or all of them. */
export const GET = libraryReaderRoute(async ({ request, teacherId }) => {
  const parentId = request.nextUrl.searchParams.get("parentId");
  const folders = await getLibraryFolders(teacherId);
  if (!parentId) return { folders };
  const parent = parentId === "root" ? null : parentId;
  return { folders: folders.filter((folder) => folder.parentId === parent) };
});

export const POST = teacherRoute(async ({ request, teacher }) => {
  const input = createFolderSchema.parse(await request.json());
  const folder = await createFolder(teacher.teacherId, input);
  revalidatePath("/library");
  return folder;
});

/** Deletes several folders at once. Their files move to the top level. */
export const DELETE = teacherRoute(async ({ request, teacher }) => {
  const { ids } = deleteFoldersSchema.parse(await request.json());
  const deleted = await deleteFolders(teacher.teacherId, ids);
  revalidatePath("/library");
  return deleted;
});
