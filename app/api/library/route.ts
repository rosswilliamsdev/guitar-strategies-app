import { getLibraryFiles } from "@/lib/library-folders";
import { libraryReaderRoute } from "@/lib/teacher-route";

export const dynamic = "force-dynamic";

/** Files in `folderId` ("root" for the top level), or in the whole library. */
export const GET = libraryReaderRoute(async ({ request, teacherId }) => {
  const folderId = request.nextUrl.searchParams.get("folderId") || undefined;
  return {
    files: await getLibraryFiles(
      teacherId,
      folderId === "root" ? null : folderId,
    ),
  };
});
