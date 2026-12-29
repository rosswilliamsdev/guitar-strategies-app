/**
 * @fileoverview Checklists, tested against a real database because students'
 * progress depends on cascades and transactions. Covers teacher checklists
 * (Curriculum) and students' own checklists (StudentChecklist).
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
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));

import { prisma } from "@/lib/db";
import { GET as listCurriculums, POST as createCurriculum } from "@/app/api/curriculums/route";
import { GET as getCurriculum, PUT as editCurriculum } from "@/app/api/curriculums/[id]/route";
import { POST as setProgress } from "@/app/api/curriculums/progress/route";
import { POST as createChecklist } from "@/app/api/student-checklists/route";
import { GET as getChecklist, PUT as editChecklist } from "@/app/api/student-checklists/[id]/route";
import {
  PATCH as toggleItem,
  PUT as updateItem,
} from "@/app/api/student-checklists/items/[id]/route";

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
  return { user, id: user.teacherProfile!.id };
}

async function makeStudent(teacherId: string) {
  const user = await prisma.user.create({
    data: {
      name: "Student",
      email: `student${++count}@example.com`,
      role: "STUDENT",
      studentProfile: { create: { teacherId } },
    },
    include: { studentProfile: true },
  });
  return { user, id: user.studentProfile!.id };
}

const signIn = (role: "TEACHER" | "STUDENT", { user, id }: { user: { id: string }; id: string }) =>
  vi.mocked(getServerSession).mockResolvedValue({
    user: {
      id: user.id,
      role,
      [role === "TEACHER" ? "teacherProfile" : "studentProfile"]: { id },
    },
  } as unknown as Session);

const request = (method: string, body?: unknown) =>
  new NextRequest("http://localhost/api", {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

const makeCurriculum = (teacherId: string, titles: string[]) =>
  prisma.curriculum.create({
    data: {
      teacherId,
      title: "Scales",
      isPublished: true,
      sections: {
        create: {
          title: "Checklist Items",
          items: { create: titles.map((title, sortOrder) => ({ title, sortOrder })) },
        },
      },
    },
    include: { sections: { include: { items: { orderBy: { sortOrder: "asc" } } } } },
  });

const makeChecklist = (studentId: string, titles: string[]) =>
  prisma.studentChecklist.create({
    data: {
      studentId,
      title: "Practice",
      items: { create: titles.map((title, sortOrder) => ({ title, sortOrder })) },
    },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });

const curriculumItems = (curriculumId: string) =>
  prisma.curriculumItem.findMany({
    where: { section: { curriculumId } },
    orderBy: { sortOrder: "asc" },
  });

describe.skipIf(!testUrl)("checklists", () => {
  let teacher: Awaited<ReturnType<typeof makeTeacher>>;
  let student: Awaited<ReturnType<typeof makeStudent>>;

  beforeEach(async () => {
    await prisma.user.deleteMany();
    process.env.RESEND_API_KEY = "test";
    sendEmail.mockReset().mockResolvedValue({ data: { id: "email" }, error: null });
    teacher = await makeTeacher();
    student = await makeStudent(teacher.id);
  });
  afterAll(() => prisma.$disconnect());

  describe("teacher checklists", () => {
    const complete = async (curriculumId: string, itemId: string) => {
      signIn("STUDENT", student);
      return setProgress(
        request("POST", { curriculumId, itemId, status: "COMPLETED" }),
      );
    };

    it("creates a checklist with its items in order", async () => {
      signIn("TEACHER", teacher);
      const response = await createCurriculum(
        request("POST", {
          title: "Chords",
          isPublished: true,
          items: ["C", "A", "G"].map((title) => ({ title })),
        }),
      );
      expect(response.status).toBe(201);
      const { curriculum } = await response.json();
      const items = await curriculumItems(curriculum.id);
      expect(items.map((item) => item.title)).toEqual(["C", "A", "G"]);
      expect(items.map((item) => item.sortOrder)).toEqual([0, 1, 2]);
    });

    it("keeps students' progress when the teacher edits the checklist", async () => {
      const curriculum = await makeCurriculum(teacher.id, ["One", "Two", "Three"]);
      const [one, two, three] = curriculum.sections[0].items;
      expect((await complete(curriculum.id, one.id)).status).toBe(200);
      expect((await complete(curriculum.id, two.id)).status).toBe(200);

      signIn("TEACHER", teacher);
      const response = await editCurriculum(
        request("PUT", {
          title: "Scales",
          items: [{ id: one.id, title: "One fixed" }, { id: three.id, title: "Three" }, { title: "Four" }],
          removedItemIds: [two.id],
        }),
        params(curriculum.id),
      );
      expect(response.status).toBe(200);

      const items = await curriculumItems(curriculum.id);
      expect(items.map((item) => item.title)).toEqual(["One fixed", "Three", "Four"]);
      expect(items[0].id).toBe(one.id);

      signIn("STUDENT", student);
      const expected = { totalItems: 3, completedItems: 1 };
      const detail = await (await getCurriculum(request("GET"), params(curriculum.id))).json();
      expect(detail.curriculum.studentProgress[0]).toMatchObject(expected);
      const list = await (await listCurriculums()).json();
      expect(list.curriculums[0].studentProgress[0]).toMatchObject(expected);
    });

    it("keeps items added elsewhere since the form was opened", async () => {
      const curriculum = await makeCurriculum(teacher.id, ["One"]);
      const [one] = curriculum.sections[0].items;
      await prisma.curriculumItem.create({
        data: { sectionId: curriculum.sections[0].id, title: "Added elsewhere", sortOrder: 1 },
      });
      signIn("TEACHER", teacher);
      await editCurriculum(
        request("PUT", { items: [{ id: one.id, title: "One" }] }),
        params(curriculum.id),
      );
      expect(await curriculumItems(curriculum.id)).toHaveLength(2);
    });

    it("adds new items to the last section", async () => {
      const curriculum = await makeCurriculum(teacher.id, ["One"]);
      const last = await prisma.curriculumSection.create({
        data: {
          curriculumId: curriculum.id,
          title: "More",
          sortOrder: 1,
          items: { create: { title: "Two", sortOrder: 1 } },
        },
        include: { items: true },
      });
      signIn("TEACHER", teacher);
      await editCurriculum(
        request("PUT", {
          items: [curriculum.sections[0].items[0], last.items[0], { title: "Three" }].map(
            (item) => ({ ...("id" in item && { id: item.id }), title: item.title }),
          ),
        }),
        params(curriculum.id),
      );
      const items = await curriculumItems(curriculum.id);
      expect(items.map((item) => item.title)).toEqual(["One", "Two", "Three"]);
      expect(items[2].sectionId).toBe(last.id);
    });

    it("can't change items in another teacher's checklist", async () => {
      const other = await makeTeacher();
      const theirs = await makeCurriculum(other.id, ["Theirs"]);
      const mine = await makeCurriculum(teacher.id, ["Mine"]);
      const [item] = theirs.sections[0].items;

      signIn("TEACHER", teacher);
      const blocked = await editCurriculum(
        request("PUT", { items: [], removedItemIds: [item.id] }),
        params(theirs.id),
      );
      expect(blocked.status).toBe(404);
      await editCurriculum(
        request("PUT", { items: [{ id: item.id, title: "Taken" }], removedItemIds: [item.id] }),
        params(mine.id),
      );
      expect((await curriculumItems(theirs.id)).map(({ title }) => title)).toEqual(["Theirs"]);
    });

    it("stays published when only the title changes", async () => {
      const curriculum = await makeCurriculum(teacher.id, []);
      signIn("TEACHER", teacher);
      await editCurriculum(request("PUT", { title: "New" }), params(curriculum.id));
      expect(
        await prisma.curriculum.findUnique({ where: { id: curriculum.id } }),
      ).toMatchObject({ title: "New", isPublished: true });
    });

    it("saves items ticked at the same time", async () => {
      // Several rounds, because the first can pass while connections are opening
      for (let round = 0; round < 5; round++) {
        const curriculum = await makeCurriculum(teacher.id, ["1", "2", "3", "4", "5"]);
        const responses = await Promise.all(
          curriculum.sections[0].items.map((item) => complete(curriculum.id, item.id)),
        );
        expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200]);
      }
    });

    it("only sends students the teacher's name", async () => {
      const curriculum = await makeCurriculum(teacher.id, ["One"]);
      signIn("STUDENT", student);
      const body = await (await getCurriculum(request("GET"), params(curriculum.id))).json();
      expect(body.curriculum.teacher).toEqual({ user: { name: "Teacher" } });
    });

    it("hides unpublished checklists from students but not their teacher", async () => {
      const curriculum = await makeCurriculum(teacher.id, ["One"]);
      await prisma.curriculum.update({
        where: { id: curriculum.id },
        data: { isPublished: false },
      });
      const open = () => getCurriculum(request("GET"), params(curriculum.id));

      expect((await complete(curriculum.id, curriculum.sections[0].items[0].id)).status).toBe(404);
      expect((await open()).status).toBe(404);
      expect((await getChecklist(request("GET"), params(curriculum.id))).status).toBe(404);
      signIn("TEACHER", teacher);
      expect((await open()).status).toBe(200);
    });

    it("rejects an unknown progress status", async () => {
      const curriculum = await makeCurriculum(teacher.id, ["One"]);
      signIn("STUDENT", student);
      const response = await setProgress(
        request("POST", {
          curriculumId: curriculum.id,
          itemId: curriculum.sections[0].items[0].id,
          status: "DONE",
        }),
      );
      expect(response.status).toBe(400);
    });
  });

  describe("students' own checklists", () => {
    beforeEach(() => signIn("STUDENT", student));

    it("saves the checklist and its items together", async () => {
      const created = await createChecklist(
        request("POST", { title: "Warmup", items: [{ title: "One" }, { title: "Two" }] }),
      );
      expect(created.status).toBe(201);
      const checklist = await created.json();
      const items = await prisma.studentChecklistItem.findMany({
        where: { checklistId: checklist.id },
        orderBy: { sortOrder: "asc" },
      });
      expect(items.map((item) => item.title)).toEqual(["One", "Two"]);

      const tooLong = await createChecklist(
        request("POST", { title: "Broken", items: [{ title: "x".repeat(201) }] }),
      );
      expect(tooLong.status).toBe(400);
      expect(await prisma.studentChecklist.count()).toBe(1);

      const edited = await editChecklist(
        request("PUT", {
          title: "Warmup",
          items: [{ id: items[1].id, title: "Two!" }, { title: "Three" }],
          removedItemIds: [items[0].id],
        }),
        params(checklist.id),
      );
      expect((await edited.json()).items.map((item: { title: string }) => item.title)).toEqual([
        "Two!",
        "Three",
      ]);
    });

    it("can't move an item into another student's checklist", async () => {
      const classmate = await makeStudent(teacher.id);
      const theirs = await makeChecklist(classmate.id, []);
      const mine = await makeChecklist(student.id, ["Mine"]);
      await updateItem(
        request("PUT", { checklistId: theirs.id, title: "Mine" }),
        params(mine.items[0].id),
      );
      expect(
        await prisma.studentChecklistItem.count({ where: { checklistId: theirs.id } }),
      ).toBe(0);
    });

    it("only accepts web links", async () => {
      const { items } = await makeChecklist(student.id, ["One"]);
      const response = await updateItem(
        request("PUT", { resourceUrl: "javascript:alert(1)" }),
        params(items[0].id),
      );
      expect(response.status).toBe(400);
    });

    it("sets the completion date once and clears it again", async () => {
      const { items } = await makeChecklist(student.id, ["One"]);
      const set = async (isCompleted: boolean) =>
        (await updateItem(request("PUT", { isCompleted }), params(items[0].id))).json();
      const first = await set(true);
      expect(first.completedAt).not.toBeNull();
      expect((await set(true)).completedAt).toBe(first.completedAt);
      expect((await set(false)).completedAt).toBeNull();
    });

    it("emails once when the checklist is finished, with the title escaped", async () => {
      const checklist = await makeChecklist(student.id, ["One"]);
      await prisma.studentChecklist.update({
        where: { id: checklist.id },
        data: { title: "<b>Hi</b>" },
      });
      const tick = () =>
        toggleItem(request("PATCH", { isCompleted: true }), params(checklist.items[0].id));
      await tick();
      await tick();
      expect(sendEmail).toHaveBeenCalledTimes(1);
      const { html } = sendEmail.mock.calls[0][0];
      expect(html).not.toContain("<b>Hi</b>");
      // Escaped once, so it reads as typed
      expect(html).toContain("&lt;b&gt;Hi");
    });

    it("doesn't email students who turned checklist emails off", async () => {
      const { items } = await makeChecklist(student.id, ["One"]);
      await prisma.emailPreference.create({
        data: { userId: student.user.id, type: "CHECKLIST_COMPLETION", enabled: false },
      });
      await toggleItem(request("PATCH", { isCompleted: true }), params(items[0].id));
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });
});
