import { revalidatePath } from "next/cache";
import { moveLibraryItems } from "@/lib/library-folders";
import { teacherRoute } from "@/lib/teacher-route";
import { moveLibraryItemsSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

/** Moves files and folders into a folder, or to the top level. All or nothing. */
export const POST = teacherRoute(async ({ request, teacher }) => {
  const input = moveLibraryItemsSchema.parse(await request.json());
  await moveLibraryItems(teacher.teacherId, input);
  revalidatePath("/library");
});
