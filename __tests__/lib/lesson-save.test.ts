import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getItemsToComplete,
  getSelectedItemIds,
  saveLesson,
  type LessonSaveInput,
} from "@/lib/lesson-save";
import type { ChecklistAPIResponse } from "@/types";

type Reply = { status?: number; body?: unknown } | "offline";
type Call = { method: string; url: string; body: unknown };

let calls: Call[];
let reply: (call: Call) => Reply | undefined;

const attachment = (id: string) => ({
  id,
  originalName: `${id}.pdf`,
  fileSize: 1,
  mimeType: "application/pdf",
  fileUrl: `https://files.test/${id}`,
});
const link = (url: string, title = "Resource Link") => ({
  title,
  url,
  description: null,
  linkType: "WEBSITE",
});

function defaultReply(call: Call): Reply {
  if (call.url === "/api/lessons/links") {
    return { body: { links: (call.body as { links: unknown[] }).links } };
  }
  if (call.url.endsWith("/attachments")) {
    const file = (call.body as FormData).get("files") as File;
    return { status: 201, body: { attachments: [attachment(file.name)] } };
  }
  if (/^\/api\/lessons(\/lesson-1)?$/.test(call.url)) {
    const version = call.method === "POST" ? 1 : 9;
    return {
      body: { lesson: { id: "lesson-1", version, links: [], attachments: [] } },
    };
  }
  return { body: {} };
}

beforeEach(() => {
  calls = [];
  reply = () => undefined;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body =
      typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    const call = { method: init.method ?? "GET", url, body };
    calls.push(call);
    const result = reply(call) ?? defaultReply(call);
    if (result === "offline") throw new TypeError("Failed to fetch");
    return Response.json(result.body ?? null, { status: result.status ?? 200 });
  });
});

afterEach(() => vi.unstubAllGlobals());

const newLesson = (overrides: Partial<LessonSaveInput> = {}): LessonSaveInput => ({
  fields: {
    studentId: "student-1",
    duration: 30,
    notes: "",
    status: "COMPLETED",
    checklistItems: null,
  },
  links: [],
  attachments: [],
  removedAttachmentIds: [],
  files: [],
  progress: [],
  ...overrides,
});

const requests = () => calls.map((call) => `${call.method} ${call.url}`);

describe("saveLesson", () => {
  it("doesn't create the lesson again when only the links failed", async () => {
    reply = (call) => (call.url === "/api/lessons/links" ? "offline" : undefined);
    const input = newLesson({ links: ["https://a.test"] });
    const first = await saveLesson(input);
    expect(first.problems).toHaveLength(1);

    calls = [];
    reply = () => undefined;
    const second = await saveLesson({ ...input, ...first });
    expect(second.problems).toEqual([]);
    expect(requests()).toEqual(["PUT /api/lessons/links"]);
  });

  it("retries only the files and practice items that failed", async () => {
    reply = (call) => {
      const isBadFile =
        call.body instanceof FormData &&
        (call.body.get("files") as File).name === "bad.pdf";
      return isBadFile || call.url.endsWith("/items/item-2")
        ? { status: 500, body: { error: "secret database detail" } }
        : undefined;
    };
    const input = newLesson({
      files: [new File(["a"], "good.pdf"), new File(["b"], "bad.pdf")],
      progress: [{ id: "item-1" }, { id: "item-2" }],
    });
    const first = await saveLesson(input);
    expect(first.files.map((file) => file.name)).toEqual(["bad.pdf"]);
    expect(first.attachments.map((file) => file.id)).toEqual(["good.pdf"]);
    expect(first.problems).toHaveLength(2);
    expect(first.problems.join()).not.toContain("secret");

    calls = [];
    reply = () => undefined;
    const second = await saveLesson({ ...input, ...first });
    expect(second.problems).toEqual([]);
    expect(requests()).toEqual([
      "POST /api/lessons/lesson-1/attachments",
      "PUT /api/student-checklists/items/item-2",
    ]);
  });

  it("sends only the changed fields, with the current version, when saving again", async () => {
    const input = newLesson();
    const first = await saveLesson(input);
    calls = [];
    const second = await saveLesson({
      ...input,
      ...first,
      fields: { ...input.fields, notes: "<p>New</p>" },
    });
    expect(calls).toEqual([
      {
        method: "PUT",
        url: "/api/lessons/lesson-1",
        body: { notes: "<p>New</p>", version: 1 },
      },
    ]);
    expect(second.saved.version).toBe(9);
  });

  it("keeps the links of a booked lesson that it completes", async () => {
    const booked = link("https://booked.test", "Tabs");
    reply = (call) =>
      call.url === "/api/lessons"
        ? {
            body: {
              lesson: { id: "lesson-1", version: 2, links: [booked], attachments: [] },
            },
          }
        : undefined;
    const result = await saveLesson(newLesson({ links: ["https://new.test"] }));
    expect(calls[1].body).toEqual({
      lessonId: "lesson-1",
      links: [booked, link("https://new.test")],
    });
    expect(result.links).toEqual(["https://booked.test", "https://new.test"]);
  });

  it("removes attachments before uploading, and counts a missing one as removed", async () => {
    reply = (call) => (call.method === "DELETE" ? { status: 404 } : undefined);
    const result = await saveLesson(
      newLesson({
        saved: { id: "lesson-1", version: 3, links: [link("https://a.test")] },
        links: ["https://a.test"],
        attachments: [attachment("kept")],
        removedAttachmentIds: ["old"],
        files: [new File(["a"], "new.pdf")],
      }),
    );
    expect(result.problems).toEqual([]);
    expect(requests()).toEqual([
      "PUT /api/lessons/lesson-1",
      "DELETE /api/lessons/lesson-1/attachments/old",
      "POST /api/lessons/lesson-1/attachments",
    ]);
  });

  it("completes a shared curriculum item again for a different student", async () => {
    const input = newLesson({ progress: [{ id: "scale", curriculumId: "c1" }] });
    const first = await saveLesson(input);
    calls = [];
    await saveLesson({
      ...input,
      ...first,
      fields: { ...input.fields, studentId: "student-2" },
    });
    expect(calls.at(-1)).toMatchObject({
      url: "/api/curriculums/progress",
      body: { studentId: "student-2", itemId: "scale" },
    });
  });

  it("doesn't take the login page for a successful save", async () => {
    vi.stubGlobal("fetch", async () => {
      const response = new Response("<html></html>");
      Object.defineProperty(response, "redirected", { value: true });
      return response;
    });
    await expect(saveLesson(newLesson())).rejects.toThrow("signed out");
  });

  it("throws with the server's reason when the lesson can't be saved", async () => {
    reply = () => ({ status: 409, body: { error: "Refresh the page" } });
    await expect(
      saveLesson(newLesson({ files: [new File(["a"], "a.pdf")] })),
    ).rejects.toThrow("Refresh the page");
    expect(calls).toHaveLength(1);
  });
});

describe("practice items", () => {
  const checklists = [
    {
      id: "checklist-1",
      createdByRole: "TEACHER",
      isCurriculum: false,
      items: [
        { id: "done", isCompleted: true },
        { id: "todo", isCompleted: false },
      ],
    },
    {
      id: "curriculum-1",
      createdByRole: "TEACHER",
      isCurriculum: true,
      items: [{ id: "scale", isCompleted: false }],
    },
  ] as unknown as ChecklistAPIResponse["checklists"];

  it("applies the teacher's changes over the saved and completed items", () => {
    expect(
      getSelectedItemIds(["saved"], checklists, { done: false, todo: true }),
    ).toEqual(["saved", "todo"]);
  });

  it("completes only unfinished items, and tells curriculums from teacher-made checklists", () => {
    expect(getItemsToComplete(checklists, ["done", "todo", "scale"])).toEqual([
      { id: "todo", curriculumId: undefined },
      { id: "scale", curriculumId: "curriculum-1" },
    ]);
  });
});
