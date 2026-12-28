import { searchLibrary } from "@/lib/library-folders";
import { libraryReaderRoute } from "@/lib/teacher-route";
import { librarySearchSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

/** Searches titles, descriptions and tags in every folder: ?q=blues */
export const GET = libraryReaderRoute(async ({ request, teacherId }) => {
  const query = librarySearchSchema.parse(
    request.nextUrl.searchParams.get("q") ?? "",
  );
  const results = await searchLibrary(teacherId, query);
  return { query, results, count: results.length };
});
