import { revalidatePath } from "next/cache";
import {
  deleteFolders,
  getLibraryFolders,
  getOwnFolder,
  renameFolder,
} from "@/lib/library-folders";
import { RouteError } from "@/lib/route-error";
import { libraryReaderRoute, teacherRoute } from "@/lib/teacher-route";
import { renameFolderSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

type Params = { id: string };

export const GET = libraryReaderRoute<Params>(async ({ teacherId, params }) => {
  const folders = await getLibraryFolders(teacherId);
  const folder = folders.find(({ id }) => id === params.id);
  if (!folder) throw new RouteError(404, "Folder not found");
  return folder;
});

export const PATCH = teacherRoute<Params>(
  async ({ request, teacher, params }) => {
    const { name } = renameFolderSchema.parse(await request.json());
    const folder = await renameFolder(teacher.teacherId, params.id, name);
    revalidatePath("/library");
    return folder;
  },
);

export const DELETE = teacherRoute<Params>(async ({ teacher, params }) => {
  await getOwnFolder(teacher.teacherId, params.id);
  const deleted = await deleteFolders(teacher.teacherId, [params.id]);
  revalidatePath("/library");
  return deleted;
});
