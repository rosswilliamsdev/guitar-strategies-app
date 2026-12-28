/**
 * Saves a lesson from the lesson form: the lesson itself, then its attachments,
 * links and practice progress.
 *
 * Each part is a separate request, so any of them can fail after the lesson is
 * saved. Those failures are returned in `problems`, along with what's left to
 * do, so that saving again finishes the job instead of repeating it.
 */
import type {
  ChecklistAPIResponse,
  LessonFormAttachment,
  LessonFormLink,
} from "@/types";

type ProgressChecklist = ChecklistAPIResponse["checklists"][number];

/** A failed request. Its message is safe to show to the user. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Fetches JSON, or throws a RequestError with a message for the user. */
export async function requestJson<T>(
  url: string,
  fallbackMessage: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new RequestError(
      `${fallbackMessage} Check your connection and try again.`,
    );
  }

  // Requests without a session are redirected to the login page
  if (response.redirected) {
    throw new RequestError(
      "You've been signed out. Sign in from another tab, then try again.",
      401,
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    // Server errors only say that something broke, so the fallback is clearer
    const reason =
      response.status < 500 &&
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : fallbackMessage;
    throw new RequestError(reason, response.status);
  }
  return body as T;
}

function sendJson<T>(
  method: "POST" | "PUT",
  url: string,
  data: unknown,
  fallbackMessage: string,
) {
  return requestJson<T>(url, fallbackMessage, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export interface LessonFields {
  studentId: string;
  duration: number;
  notes: string;
  status: string;
  checklistItems: string | null;
}

/** What the server already has for this lesson. */
export interface SavedLesson {
  id: string;
  version: number;
  links: LessonFormLink[];
  /** The fields as last sent from this form. Missing until the first save. */
  fields?: LessonFields;
  /** Practice items this form already marked as completed */
  completedItemIds?: string[];
}

export interface LessonSaveInput {
  /** Missing when the lesson hasn't been created yet */
  saved?: SavedLesson;
  /** Stays the same across retries, so the server creates the lesson once */
  requestKey?: string;
  fields: LessonFields;
  links: string[];
  attachments: LessonFormAttachment[];
  removedAttachmentIds: string[];
  files: File[];
  progress: PracticeItemRef[];
}

export interface LessonSaveResult {
  saved: SavedLesson;
  /** What failed after the lesson was saved. Empty when everything worked. */
  problems: string[];
  links: string[];
  attachments: LessonFormAttachment[];
  removedAttachmentIds: string[];
  files: File[];
}

interface LessonResponse {
  lesson: {
    id: string;
    version: number;
    links: LessonFormLink[];
    attachments: LessonFormAttachment[];
  };
}

function errorMessage(error: unknown): string {
  return error instanceof RequestError ? error.message : "Please try again.";
}

function detectLinkType(url: string): string {
  if (url.includes("youtube.com") || url.includes("youtu.be")) return "YOUTUBE";
  if (url.includes("vimeo.com")) return "VIMEO";
  if (url.includes("spotify.com")) return "SPOTIFY";
  return "WEBSITE";
}

/** The fields that differ from the last save, or all of them on the first. */
function changedFields(
  fields: LessonFields,
  previous: LessonFields | undefined,
): Partial<LessonFields> {
  if (!previous) return fields;
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([key, value]) => previous[key as keyof LessonFields] !== value,
    ),
  );
}

async function saveFields(
  { saved, fields, requestKey }: LessonSaveInput,
): Promise<LessonResponse["lesson"] | null> {
  const fallback = "The lesson couldn't be saved.";
  if (!saved) {
    const { lesson } = await sendJson<LessonResponse>(
      "POST",
      "/api/lessons",
      { ...fields, date: new Date().toISOString(), requestKey },
      fallback,
    );
    return lesson;
  }

  // Creating a lesson can complete a booked one, which keeps its own length and
  // prepared notes. Sending only what changed since then doesn't undo that.
  const changes = changedFields(fields, saved.fields);
  if (Object.keys(changes).length === 0) return null;

  const { lesson } = await sendJson<LessonResponse>(
    "PUT",
    `/api/lessons/${saved.id}`,
    { ...changes, version: saved.version },
    fallback,
  );
  return lesson;
}

async function removeAttachments(lessonId: string, ids: string[]) {
  const failed: string[] = [];
  for (const id of ids) {
    try {
      await requestJson(
        `/api/lessons/${lessonId}/attachments/${id}`,
        "The attachment couldn't be removed.",
        { method: "DELETE" },
      );
    } catch (error) {
      const alreadyGone = error instanceof RequestError && error.status === 404;
      if (!alreadyGone) failed.push(id);
    }
  }
  return failed;
}

/** Uploads files one at a time, so one failure doesn't affect the others. */
async function uploadFiles(lessonId: string, files: File[]) {
  const uploaded: LessonFormAttachment[] = [];
  const failed: File[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const body = new FormData();
    body.append("files", file);
    try {
      const result = await requestJson<{ attachments: LessonFormAttachment[] }>(
        `/api/lessons/${lessonId}/attachments`,
        "The upload failed.",
        { method: "POST", body },
      );
      uploaded.push(...result.attachments);
    } catch (error) {
      failed.push(file);
      problems.push(`${file.name} wasn't uploaded. ${errorMessage(error)}`);
    }
  }
  return { uploaded, failed, problems };
}

async function completeItem(studentId: string, item: PracticeItemRef) {
  const fallback = "The practice item couldn't be updated.";
  if (item.curriculumId) {
    await sendJson(
      "POST",
      "/api/curriculums/progress",
      {
        studentId,
        curriculumId: item.curriculumId,
        itemId: item.id,
        status: "COMPLETED",
      },
      fallback,
    );
  } else {
    await sendJson(
      "PUT",
      `/api/student-checklists/items/${item.id}`,
      { isCompleted: true },
      fallback,
    );
  }
}

/** Throws a RequestError if the lesson itself can't be saved. */
export async function saveLesson(
  input: LessonSaveInput,
): Promise<LessonSaveResult> {
  const { fields, files, removedAttachmentIds } = input;
  const problems: string[] = [];

  const lesson = await saveFields(input);
  const lessonId = input.saved?.id ?? lesson?.id;
  const version = lesson?.version ?? input.saved?.version;
  if (!lessonId || version === undefined) {
    throw new RequestError("The lesson couldn't be saved.");
  }

  // Remove before uploading, because lessons have a limited number of attachments
  const failedRemovals = await removeAttachments(lessonId, removedAttachmentIds);
  if (failedRemovals.length > 0) {
    problems.push(
      failedRemovals.length === 1
        ? "1 attachment couldn't be removed."
        : `${failedRemovals.length} attachments couldn't be removed.`,
    );
  }

  const uploads = await uploadFiles(lessonId, files);
  problems.push(...uploads.problems);

  // A new lesson can complete a booked one that already has links
  let savedLinks = input.saved?.links ?? lesson?.links ?? [];
  const savedUrls = savedLinks.map((link) => link.url);
  const links = input.saved
    ? input.links
    : [...new Set([...savedUrls, ...input.links])];
  if (JSON.stringify(links) !== JSON.stringify(savedUrls)) {
    try {
      const result = await sendJson<{ links: LessonFormLink[] }>(
        "PUT",
        "/api/lessons/links",
        {
          lessonId,
          links: links.map(
            (url) =>
              savedLinks.find((link) => link.url === url) ?? {
                title: "Resource Link",
                url,
                description: null,
                linkType: detectLinkType(url),
              },
          ),
        },
        "The links couldn't be saved.",
      );
      savedLinks = result.links;
    } catch (error) {
      problems.push(errorMessage(error));
    }
  }

  // One at a time, because each update recalculates the curriculum's progress
  // Students share their teacher's curriculum items, so start over for a new one
  const sameStudent = input.saved?.fields?.studentId === fields.studentId;
  const completedItemIds = sameStudent
    ? [...(input.saved?.completedItemIds ?? [])]
    : [];
  let failedItems = 0;
  for (const item of input.progress) {
    if (completedItemIds.includes(item.id)) continue;
    try {
      await completeItem(fields.studentId, item);
      completedItemIds.push(item.id);
    } catch {
      failedItems += 1;
    }
  }
  if (failedItems > 0) {
    problems.push(
      failedItems === 1
        ? "1 practice item couldn't be marked as completed."
        : `${failedItems} practice items couldn't be marked as completed.`,
    );
  }

  return {
    saved: { id: lessonId, version, links: savedLinks, fields, completedItemIds },
    problems,
    links,
    attachments: [
      ...(lesson?.attachments ?? input.attachments).filter(
        (attachment) => !removedAttachmentIds.includes(attachment.id),
      ),
      ...uploads.uploaded,
    ],
    removedAttachmentIds: failedRemovals,
    files: uploads.failed,
  };
}

/** Emails the lesson summary to the student, even if the page is closing. */
export async function sendLessonEmail(lessonId: string): Promise<void> {
  await requestJson(
    `/api/lessons/${lessonId}/send-email`,
    "The lesson email couldn't be sent.",
    { method: "POST", keepalive: true },
  );
}

export interface PracticeItemRef {
  id: string;
  /** Set for curriculum items, which are tracked separately from checklists */
  curriculumId?: string;
}

/**
 * Which practice items are ticked: the lesson's own and those already completed,
 * with the teacher's changes on top. Keeping the changes separate means that
 * reloading the checklists can't undo them.
 */
export function getSelectedItemIds(
  lessonItemIds: string[],
  checklists: ProgressChecklist[],
  changes: Record<string, boolean>,
): string[] {
  const completed = checklists.flatMap((checklist) =>
    checklist.items.filter((item) => item.isCompleted).map((item) => item.id),
  );
  const selected = new Set([...lessonItemIds, ...completed]);
  for (const [id, isSelected] of Object.entries(changes)) {
    if (isSelected) selected.add(id);
    else selected.delete(id);
  }
  return [...selected];
}

/** The ticked items that still need to be marked as completed. */
export function getItemsToComplete(
  checklists: ProgressChecklist[],
  selectedIds: string[],
): PracticeItemRef[] {
  return checklists.flatMap((checklist) =>
    checklist.items
      .filter((item) => !item.isCompleted && selectedIds.includes(item.id))
      .map((item) => ({
        id: item.id,
        curriculumId: checklist.isCurriculum ? checklist.id : undefined,
      })),
  );
}
