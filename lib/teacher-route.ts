/**
 * @fileoverview Wrappers for API routes used by teachers, store owners and the
 * platform owner. They check access and turn RouteErrors into responses.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma, type Store } from "@prisma/client";
import { ZodError } from "zod";
import { authOptions } from "@/lib/auth";
import { getLibraryTeacherId } from "@/lib/library-folders";
import { apiLog } from "@/lib/logger";
import { rateLimit } from "@/lib/rate-limit";
import { RouteError } from "@/lib/route-error";
import { getStoreOwnership } from "@/lib/store-access";

export interface TeacherActor {
  userId: string;
  teacherId: string;
  name: string;
  email: string;
}

type Context<P> = { params: Promise<P> };
type RouteOptions = { rateLimit?: "EMAIL" | "UPLOAD" };

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status });

async function respond(
  request: NextRequest,
  options: RouteOptions,
  run: () => Promise<unknown>,
): Promise<NextResponse> {
  try {
    if (options.rateLimit) {
      const limited = await rateLimit(request, options.rateLimit);
      if (limited) return limited;
    }
    return NextResponse.json({ success: true, data: (await run()) ?? null });
  } catch (error) {
    if (error instanceof RouteError) return fail(error.status, error.message);
    if (error instanceof ZodError) return fail(400, error.issues[0].message);
    if (error instanceof SyntaxError) return fail(400, "Invalid request");
    // Two changes to the same records at once: the database rejected one of them
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2002")
    ) {
      return fail(409, "This was just changed by someone else. Refresh and try again.");
    }
    apiLog.error("API error", {
      method: request.method,
      path: request.nextUrl.pathname,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return fail(500, "Something went wrong. Please try again.");
  }
}

async function requireTeacher(): Promise<TeacherActor> {
  const session = await getServerSession(authOptions);
  if (!session?.user) throw new RouteError(401, "Please sign in");
  const { user } = session;
  if (user.role !== "TEACHER" || !user.teacherProfile?.id) {
    throw new RouteError(403, "Teacher access required");
  }
  return {
    userId: user.id,
    teacherId: user.teacherProfile.id,
    name: user.name ?? "Your teacher",
    email: user.email ?? "",
  };
}

/** Any signed-in teacher. The handler must still check who owns the record. */
export function teacherRoute<P = object>(
  handler: (ctx: {
    request: NextRequest;
    teacher: TeacherActor;
    params: P;
  }) => Promise<unknown>,
  options: RouteOptions = {},
) {
  return (request: NextRequest, { params }: Context<P>) =>
    respond(request, options, async () =>
      handler({ request, teacher: await requireTeacher(), params: await params }),
    );
}

/** Reading a library: a teacher's own, or their teacher's for a student. */
export function libraryReaderRoute<P = object>(
  handler: (ctx: {
    request: NextRequest;
    teacherId: string;
    params: P;
  }) => Promise<unknown>,
) {
  return (request: NextRequest, { params }: Context<P>) =>
    respond(request, {}, async () => {
      const session = await getServerSession(authOptions);
      if (!session?.user) throw new RouteError(401, "Please sign in");
      const teacherId = await getLibraryTeacherId(session.user);
      if (!teacherId) throw new RouteError(403, "Library access required");
      return handler({ request, teacherId, params: await params });
    });
}

/** The owner of an active store. The store always comes from the database. */
export function storeOwnerRoute<P = object>(
  handler: (ctx: {
    request: NextRequest;
    teacher: TeacherActor;
    store: Store;
    params: P;
  }) => Promise<unknown>,
  options: RouteOptions = {},
) {
  return teacherRoute<P>(async (ctx) => {
    const store = await getStoreOwnership(ctx.teacher.teacherId);
    if (!store) throw new RouteError(403, "Store owner access required");
    return handler({ ...ctx, store });
  }, options);
}

/** The platform owner. */
export function platformOwnerRoute<P = object>(
  handler: (ctx: { request: NextRequest; params: P }) => Promise<unknown>,
) {
  return (request: NextRequest, { params }: Context<P>) =>
    respond(request, {}, async () => {
      const session = await getServerSession(authOptions);
      if (!session?.user) throw new RouteError(401, "Please sign in");
      const { user } = session;
      const isOwner =
        user.role === "ADMIN" ||
        (user.role === "TEACHER" && user.teacherProfile?.isAdmin === true);
      if (!isOwner) throw new RouteError(403, "Admin access required");
      return handler({ request, params: await params });
    });
}
