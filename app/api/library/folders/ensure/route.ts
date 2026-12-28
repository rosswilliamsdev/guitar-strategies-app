import { revalidatePath } from "next/cache";
import { ensureFolders } from "@/lib/library-folders";
import { teacherRoute } from "@/lib/teacher-route";
import { ensureFoldersSchema } from "@/lib/validations";

/**
 * Finds or creates nested folders for a folder upload. Each path is a list of
 * names, and the returned ids are in the same order as the paths.
 */
export const POST = teacherRoute(async ({ request, teacher }) => {
  const input = ensureFoldersSchema.parse(await request.json());
  const ids = await ensureFolders(teacher.teacherId, input);
  revalidatePath("/library");
  return { ids };
});
