import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import {
  deleteFileFromBlob,
  generateUniqueFileName,
  readFileFromBlob,
  uploadFileToBlob,
} from "@/lib/blob-storage";
import { prisma } from "@/lib/db";
import { apiLog } from "@/lib/logger";
import { canAccessTeacherContent } from "@/lib/ownership";
import {
  detectImageType,
  getImagePath,
  MAX_IMAGE_BYTES,
} from "@/lib/recommendation-image";
import { RouteError } from "@/lib/route-error";
import { teacherRoute } from "@/lib/teacher-route";

type Params = { id: string };

const imageSchema = z
  .instanceof(File, { error: "Choose a picture" })
  .refine((file) => file.size > 0, "Choose a picture")
  .refine((file) => file.size <= MAX_IMAGE_BYTES, "That picture is too large");

const notFound = () =>
  NextResponse.json({ error: "Picture not found" }, { status: 404 });

/** The picture, for the teacher who added it and their current students. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<Params> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }

    const { id } = await params;
    const recommendation = await prisma.recommendation.findUnique({
      where: { id },
      select: { imageUrl: true, teacherId: true },
    });
    if (
      !recommendation?.imageUrl ||
      !(await canAccessTeacherContent(session.user, recommendation.teacherId))
    ) {
      return notFound();
    }

    // Sent from here because the security policy blocks images from storage
    const { bytes, contentType } = await readFileFromBlob(
      recommendation.imageUrl,
    );
    return new NextResponse(bytes, { headers: { "Content-Type": contentType } });
  } catch (error) {
    apiLog.error("Couldn't load a recommendation picture", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Couldn't load the picture" },
      { status: 500 },
    );
  }
}

async function getOwnRecommendation(id: string, teacherId: string) {
  const recommendation = await prisma.recommendation.findFirst({
    where: { id, teacherId },
    select: { id: true, imageUrl: true },
  });
  if (!recommendation) throw new RouteError(404, "Recommendation not found");
  return recommendation;
}

/** Adds or replaces the picture. Expects form data with a `file`. */
export const PUT = teacherRoute<Params>(
  async ({ request, teacher, params }) => {
    const recommendation = await getOwnRecommendation(
      params.id,
      teacher.teacherId,
    );

    const form = await request.formData().catch(() => {
      throw new RouteError(400, "Choose a picture");
    });
    const file = imageSchema.parse(form.get("file"));
    const bytes = new Uint8Array(await file.arrayBuffer());
    const image = detectImageType(bytes);
    if (!image) throw new RouteError(400, "Use a JPG, PNG or WebP picture");

    const name = `picture.${image.extension}`;
    const { url } = await uploadFileToBlob(
      new File([bytes], name, { type: image.type }),
      `recommendations/${teacher.teacherId}/${generateUniqueFileName(name)}`,
    );

    let updated;
    try {
      updated = await prisma.recommendation.update({
        where: { id: recommendation.id, teacherId: teacher.teacherId },
        data: { imageUrl: url },
      });
    } catch (error) {
      await deleteFileFromBlob(url);
      throw error;
    }
    if (recommendation.imageUrl) {
      await deleteFileFromBlob(recommendation.imageUrl);
    }
    return { image: getImagePath(updated) };
  },
  { rateLimit: "UPLOAD" },
);

/** Removes the picture. The recommendation goes back to its category icon. */
export const DELETE = teacherRoute<Params>(async ({ teacher, params }) => {
  const recommendation = await getOwnRecommendation(
    params.id,
    teacher.teacherId,
  );
  if (!recommendation.imageUrl) return;

  await prisma.recommendation.update({
    where: { id: recommendation.id, teacherId: teacher.teacherId },
    data: { imageUrl: null },
  });
  await deleteFileFromBlob(recommendation.imageUrl);
});
