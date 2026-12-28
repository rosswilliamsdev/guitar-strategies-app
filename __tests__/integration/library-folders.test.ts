/**
 * @fileoverview Library folders, tested against a real database because their
 * paths, deletion and ordering depend on transactions and constraints.
 *
 * Skipped unless TEST_DATABASE_URL points to a migrated, disposable database on
 * this machine: every test starts by deleting all users.
 */

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import type { Session } from "next-auth";

const testUrl = vi.hoisted(() => {
  const url = process.env.TEST_DATABASE_URL;
  if (url && !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("TEST_DATABASE_URL must be local: these tests delete all users");
  }
  // Prisma needs a URL to load, even when the tests are skipped
  process.env.DATABASE_URL = url ?? "postgresql://unused@localhost:1/unused";
  return url;
});

const auth = vi.hoisted(() => ({ getServerSession: vi.fn() }));
vi.mock("next-auth", () => auth);
vi.mock("next-auth/next", () => auth);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue(null),
  withRateLimit: (handler: unknown) => handler,
  RATE_LIMITS: {},
}));
const uploadFile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/blob-storage", () => ({
  uploadFileToBlob: uploadFile,
  buildLibraryPath: () => "library/file",
  deleteFileFromBlob: vi.fn(),
}));

import { prisma } from "@/lib/db";
import { GET as listFiles } from "@/app/api/library/route";
import {
  DELETE as deleteMany,
  GET as listFolders,
  POST as create,
} from "@/app/api/library/folders/route";
import {
  DELETE as deleteOne,
  GET as getOne,
  PATCH as rename,
} from "@/app/api/library/folders/[id]/route";
import { POST as ensure } from "@/app/api/library/folders/ensure/route";
import { GET as search } from "@/app/api/library/search/route";
import { POST as upload } from "@/app/api/library/upload/route";

let count = 0;

async function makeTeacher() {
  const user = await prisma.user.create({
    data: {
      name: "Teacher",
      email: `teacher${++count}@example.com`,
      role: "TEACHER",
      teacherProfile: { create: {} },
    },
    include: { teacherProfile: true },
  });
  return { id: user.teacherProfile!.id, userId: user.id };
}
type Teacher = Awaited<ReturnType<typeof makeTeacher>>;

const signInTeacher = (teacher: Teacher) =>
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: teacher.userId, role: "TEACHER", teacherProfile: { id: teacher.id } },
  } as Session);

async function signInStudentOf(teacher: Teacher) {
  const user = await prisma.user.create({
    data: {
      name: "Student",
      email: `student${++count}@example.com`,
      role: "STUDENT",
      studentProfile: { create: { teacherId: teacher.id } },
    },
    include: { studentProfile: true },
  });
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: user.id, role: "STUDENT", studentProfile: user.studentProfile },
  } as unknown as Session);
  return user;
}

const request = (method: string, body?: unknown, query = "") =>
  new NextRequest(`http://localhost/api/library${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = <T extends object>(value: T) => ({ params: Promise.resolve(value) });
const none = params({});

async function result(response: Response) {
  const body = await response.json();
  return { status: response.status, data: body.data, error: body.error };
}

const add = async (name: string, parentId?: string | null) =>
  result(await create(request("POST", { name, parentId }), none));
const addId = async (name: string, parentId?: string | null) =>
  (await add(name, parentId)).data.id as string;
const renameTo = async (id: string, name: string) =>
  result(await rename(request("PATCH", { name }), params({ id })));
const remove = async (...ids: string[]) =>
  result(await deleteMany(request("DELETE", { ids }), none));
const find = async (query: string) =>
  result(await search(request("GET", undefined, `?q=${encodeURIComponent(query)}`), none));

const addFile = (teacher: Teacher, title: string, folderId?: string, description?: string) =>
  prisma.libraryItem.create({
    data: {
      title,
      description,
      folderId,
      teacherId: teacher.id,
      fileName: `${title}.pdf`,
      fileUrl: "https://files.example/secret",
      fileSize: 1,
    },
  });
const pathOf = async (id: string) =>
  (await prisma.libraryFolder.findUniqueOrThrow({ where: { id } })).path;

describe.skipIf(!testUrl)("library folders", () => {
  let teacher: Teacher;
  let other: Teacher;

  beforeEach(async () => {
    await prisma.user.deleteMany();
    teacher = await makeTeacher();
    other = await makeTeacher();
    signInTeacher(teacher);
  });
  afterAll(() => prisma.$disconnect());

  describe("creating", () => {
    it("builds paths through many levels", async () => {
      let parentId: string | null = null;
      for (const name of ["a", "b", "c", "d", "e", "f"]) {
        parentId = await addId(name, parentId);
      }
      expect(await pathOf(parentId!)).toBe("/a/b/c/d/e/f");
    });

    it("refuses a duplicate name in the same place, including the top level", async () => {
      const songs = await addId("Songs");
      expect(await add("Songs")).toMatchObject({
        status: 409,
        error: 'A folder named "Songs" already exists here',
      });
      await addId("Songs", songs);
      expect((await add("Songs", songs)).status).toBe(409);
    });

    it("creates one folder when two tabs create the same one", async () => {
      const statuses = (await Promise.all([add("Songs"), add("Songs")])).map((r) => r.status);
      expect(statuses.sort()).toEqual([200, 409]);
    });

    it("refuses bad names, missing parents and another teacher's parent", async () => {
      expect((await add("a/b")).status).toBe(400);
      expect((await add("Blues", "missing")).status).toBe(404);
      signInTeacher(other);
      const theirs = await addId("Theirs");
      signInTeacher(teacher);
      expect((await add("Blues", theirs)).status).toBe(403);
    });

    it("explains when a path gets too long to store", async () => {
      let parentId: string | null = null;
      let last = await add("🎸".repeat(50), parentId);
      while (last.status === 200) {
        parentId = last.data.id;
        last = await add("🎸".repeat(50), parentId);
      }
      expect(last).toMatchObject({ status: 400, error: expect.stringContaining("nested too deeply") });
    });
  });

  describe("finding or creating for a folder upload", () => {
    const ensurePaths = async (paths: string[][], parentId?: string) =>
      result(await ensure(request("POST", { paths, parentId }), none));

    it("creates each missing folder once and reuses the rest", async () => {
      const top = await addId("Top");
      const songs = await addId("Songs", top);
      const paths = [["Songs", "Blues", "Slow"], ["Songs"], ["Songs", "Jazz"], ["Songs", "Blues"]];
      const { data } = await ensurePaths(paths, top);
      expect(await Promise.all(data.ids.map(pathOf))).toEqual([
        "/Top/Songs/Blues/Slow", "/Top/Songs", "/Top/Songs/Jazz", "/Top/Songs/Blues",
      ]);
      expect(data.ids[1]).toBe(songs);
      const slow = await prisma.libraryFolder.findUnique({ where: { id: data.ids[0] } });
      expect(slow?.parentId).toBe(data.ids[3]);
      expect((await ensurePaths(paths, top)).data.ids).toEqual(data.ids);
      expect(await prisma.libraryFolder.count()).toBe(5);
    });

    it("treats differently encoded accents as the same folder", async () => {
      const { data } = await ensurePaths([["Caf\u00e9"], ["Cafe\u0301"]]);
      expect(data.ids[0]).toBe(data.ids[1]);
    });

    it("works from two tabs at once", async () => {
      const [a, b] = await Promise.all([ensurePaths([["A", "B"]]), ensurePaths([["A", "B"]])]);
      expect(a.data.ids).toEqual(b.data.ids);
    });

    it("refuses other teachers' folders, bad names and students", async () => {
      const mine = await addId("Mine");
      expect((await ensurePaths([["ok"], ["a/b"]])).status).toBe(400);
      signInTeacher(other);
      expect((await ensurePaths([["A"]], mine)).status).toBe(403);
      await signInStudentOf(teacher);
      expect((await ensurePaths([["A"]], mine)).status).toBe(403);
      expect(await prisma.libraryFolder.count()).toBe(1);
    });
  });

  describe("renaming", () => {
    it("updates the paths below it and nothing else", async () => {
      // "_" and "%" are wildcards in SQL patterns
      const target = await addId("a_%");
      const child = await addId("🎸 child", target);
      const grandchild = await addId("a_%", child);
      const similar = await addId("abc");
      const similarChild = await addId("child", similar);
      const longer = await addId("a_% 2");
      signInTeacher(other);
      const theirChild = await addId("child", await addId("a_%"));
      signInTeacher(teacher);

      expect((await renameTo(target, "Büro 🎵")).status).toBe(200);

      expect(await pathOf(target)).toBe("/Büro 🎵");
      expect(await pathOf(child)).toBe("/Büro 🎵/🎸 child");
      expect(await pathOf(grandchild)).toBe("/Büro 🎵/🎸 child/a_%");
      expect(await pathOf(similarChild)).toBe("/abc/child");
      expect(await pathOf(longer)).toBe("/a_% 2");
      expect(await pathOf(theirChild)).toBe("/a_%/child");
    });

    it("renames a nested folder and allows a change of case", async () => {
      const blues = await addId("blues", await addId("Songs"));
      const file = await addFile(teacher, "12 bar", blues);
      expect((await renameTo(blues, "Blues")).data.path).toBe("/Songs/Blues");
      expect((await renameTo(blues, "Blues")).status).toBe(200);
      const after = await prisma.libraryItem.findUnique({ where: { id: file.id } });
      expect(after?.folderId).toBe(blues);
    });

    it("refuses a name that is taken and another teacher's folder", async () => {
      const songs = await addId("Songs");
      await addId("Blues");
      expect((await renameTo(songs, "Blues")).status).toBe(409);
      signInTeacher(other);
      expect((await renameTo(songs, "Mine")).status).toBe(403);
      expect(await pathOf(songs)).toBe("/Songs");
    });

    it("keeps paths right when a folder is added during a rename", async () => {
      const songs = await addId("Songs");
      const [, ...added] = await Promise.all([
        renameTo(songs, "Tunes"),
        ...["a", "b", "c"].map((name) => add(name, songs)),
      ]);
      for (const { data } of added) {
        expect(await pathOf(data.id)).toBe(`/Tunes/${data.name}`);
      }
    });
  });

  describe("deleting", () => {
    it("deletes everything below and moves the files to the top level", async () => {
      const songs = await addId("Songs");
      const blues = await addId("Blues", songs);
      const keep = await addId("Songs 2");
      await addFile(teacher, "one", songs);
      await addFile(teacher, "two", blues);
      const kept = await addFile(teacher, "three", keep);

      expect((await remove(songs, blues)).data).toEqual({ foldersDeleted: 2, filesMoved: 2 });

      const files = await prisma.libraryItem.findMany();
      expect(files).toHaveLength(3);
      expect(files.filter((f) => f.folderId === null)).toHaveLength(2);
      expect(files.find((f) => f.id === kept.id)?.folderId).toBe(keep);
      expect(await prisma.libraryFolder.count()).toBe(1);
    });

    it("refuses another teacher's folder and deletes nothing", async () => {
      const mine = await addId("Mine");
      signInTeacher(other);
      const theirs = await addId("Theirs");
      expect((await remove(theirs, mine)).status).toBe(404);
      const single = await deleteOne(request("DELETE"), params({ id: mine }));
      expect(single.status).toBe(403);
      expect(await prisma.libraryFolder.count()).toBe(2);
    });
  });

  describe("reading", () => {
    it("counts what is directly inside and at every level", async () => {
      const songs = await addId("Songs");
      const blues = await addId("Blues", songs);
      await addFile(teacher, "one", songs);
      await addFile(teacher, "two", blues);
      const { data } = await result(await getOne(request("GET"), params({ id: songs })));
      expect(data).toMatchObject({
        childCount: 1, fileCount: 1, totalFolders: 1, totalFiles: 2,
      });
    });

    it("filters folders and files by where they are", async () => {
      const songs = await addId("Songs");
      await addId("Blues", songs);
      await addFile(teacher, "top");
      await addFile(teacher, "inside", songs);
      const folders = async (query: string) =>
        (await result(await listFolders(request("GET", undefined, query), none))).data.folders.length;
      const files = async (query: string) =>
        (await result(await listFiles(request("GET", undefined, query), none))).data.files.map(
          (f: { title: string }) => f.title,
        );
      expect(await folders("")).toBe(2);
      expect(await folders("?parentId=root")).toBe(1);
      expect(await files("")).toEqual(["inside", "top"]);
      expect(await files("?folderId=root")).toEqual(["top"]);
      expect(await files(`?folderId=${songs}`)).toEqual(["inside"]);
    });

    it("searches every folder, best matches first, without exposing file URLs", async () => {
      const blues = await addId("Blues", await addId("Songs"));
      await addFile(teacher, "Scales", undefined, "for blues");
      await addFile(teacher, "12 bar blues", blues);
      await addFile(teacher, "Blues shuffle");
      await addFile(other, "Blues of another teacher");
      const { data } = await find("BLUES");
      expect(data.results.map((r: { title: string }) => r.title)).toEqual([
        "Blues shuffle", "12 bar blues", "Scales",
      ]);
      expect(data.results[1].folderPath).toBe("/Songs/Blues");
      expect(JSON.stringify(data)).not.toContain("files.example");
    });

    it("treats special characters in a search as plain text", async () => {
      await addFile(teacher, "100% C# \\ it's");
      await addFile(teacher, "plain");
      for (const query of ["0%", "C#", "it's", "# \\"]) {
        expect((await find(query)).data.count).toBe(1);
      }
      expect((await find("%%")).data.count).toBe(0);
      expect((await find("__")).data.count).toBe(0);
      expect((await find("a")).status).toBe(400);
    });
  });

  describe("students", () => {
    it("see their current teacher's library but can't change it", async () => {
      const songs = await addId("Songs");
      await addFile(teacher, "Blues", songs);
      const student = await signInStudentOf(teacher);

      const { data } = await result(await listFolders(request("GET"), none));
      expect(data.folders).toHaveLength(1);
      expect((await find("blues")).data.count).toBe(1);
      expect((await add("Mine")).status).toBe(403);
      expect((await renameTo(songs, "Mine")).status).toBe(403);
      expect((await remove(songs)).status).toBe(403);

      // The session still names the old teacher
      await prisma.studentProfile.update({
        where: { userId: student.id },
        data: { teacherId: other.id },
      });
      expect((await find("blues")).data.count).toBe(0);
    });

    it("need to sign in", async () => {
      vi.mocked(getServerSession).mockResolvedValue(null);
      expect((await find("blues")).status).toBe(401);
      expect((await add("Songs")).status).toBe(401);
    });
  });

  describe("uploading", () => {
    const send = async (folderId?: string) => {
      const form = new FormData();
      form.set("file", new File(["x"], "blues.pdf", { type: "application/pdf" }));
      form.set("instrument", "GUITAR");
      if (folderId) form.set("folderId", folderId);
      const response = await upload(
        new NextRequest("http://localhost/api/library/upload", { method: "POST", body: form }),
        none,
      );
      return { status: response.status, body: await response.json() };
    };

    beforeEach(() => {
      uploadFile.mockReset().mockResolvedValue({ url: "https://files.example/x" });
    });

    it("puts the file in the folder, or at the top level", async () => {
      const songs = await addId("Songs");
      expect((await send(songs)).body.item.folderId).toBe(songs);
      expect((await send()).body.item.folderId).toBeNull();
    });

    it("refuses a bad folder before storing the file", async () => {
      signInTeacher(other);
      const theirs = await addId("Theirs");
      signInTeacher(teacher);
      expect((await send("missing")).status).toBe(400);
      expect((await send(theirs)).status).toBe(403);
      expect(uploadFile).not.toHaveBeenCalled();
    });

    it("keeps the file when its folder is deleted during the upload", async () => {
      const songs = await addId("Songs");
      uploadFile.mockImplementation(async () => {
        await prisma.libraryFolder.delete({ where: { id: songs } });
        return { url: "https://files.example/x" };
      });
      const { status, body } = await send(songs);
      expect(status).toBe(201);
      expect(body).toMatchObject({ folderDeleted: true, item: { folderId: null } });
    });
  });
});
