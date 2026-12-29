/**
 * @fileoverview Recommendation pictures: who can see and change them, what is
 * accepted, and that replaced files are deleted.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
const db = vi.hoisted(() => ({
  recommendation: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  studentProfile: { findFirst: vi.fn() },
}));
const logger = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}));
const storage = vi.hoisted(() => ({
  uploadFileToBlob: vi.fn(),
  deleteFileFromBlob: vi.fn(),
  readFileFromBlob: vi.fn(),
  generateUniqueFileName: (name: string) => `unique-${name}`,
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/logger", () => ({ log: logger, apiLog: logger, authLog: logger }));
vi.mock("@/lib/blob-storage", () => storage);
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn().mockResolvedValue(null) }));

import { DELETE, GET, PUT } from "@/app/api/recommendations/[id]/image/route";
import { mockStudentSession, mockTeacherSession } from "../setup/test-helpers";

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
const OLD = "https://bucket.s3.us-east-1.amazonaws.com/old.jpg";
const NEW = "https://bucket.s3.us-east-1.amazonaws.com/new.jpg";
const teacherId = mockTeacherSession.user.teacherProfile!.id;
const context = { params: Promise.resolve({ id: "rec-1" }) };

const request = (method: string, file?: File) => {
  const body = new FormData();
  if (file) body.append("file", file);
  return new NextRequest("http://localhost/api/recommendations/rec-1/image", {
    method,
    body: method === "PUT" ? body : undefined,
  });
};
const picture = (bytes: number[], type = "image/jpeg") =>
  new File([new Uint8Array(bytes)], "../my photo.jpg", { type });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockResolvedValue(mockTeacherSession);
  db.recommendation.findUnique.mockResolvedValue({ imageUrl: OLD, teacherId });
  db.recommendation.findFirst.mockResolvedValue({ id: "rec-1", imageUrl: OLD });
  db.recommendation.update.mockResolvedValue({
    id: "rec-1",
    imageUrl: NEW,
    updatedAt: new Date(5),
  });
  storage.uploadFileToBlob.mockResolvedValue({ url: NEW });
  storage.readFileFromBlob.mockResolvedValue({
    bytes: new Uint8Array(JPEG),
    contentType: "image/jpeg",
  });
});

describe("seeing a picture", () => {
  it("sends it to the teacher", async () => {
    const response = await GET(request("GET"), context);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(JPEG);
    expect(storage.readFileFromBlob).toHaveBeenCalledWith(OLD);
  });

  it.each([
    ["the teacher's current student", { id: "student" }, 200],
    ["a student who left or has another teacher", null, 404],
  ])("answers %s", async (_name, match, status) => {
    vi.mocked(getServerSession).mockResolvedValue(mockStudentSession);
    db.studentProfile.findFirst.mockResolvedValue(match);
    expect((await GET(request("GET"), context)).status).toBe(status);
  });

  it("hides it from another teacher and from visitors", async () => {
    db.recommendation.findUnique.mockResolvedValue({
      imageUrl: OLD,
      teacherId: "someone-else",
    });
    expect((await GET(request("GET"), context)).status).toBe(404);
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await GET(request("GET"), context)).status).toBe(401);
    expect(storage.readFileFromBlob).not.toHaveBeenCalled();
  });

  it("answers 404 without a picture", async () => {
    db.recommendation.findUnique.mockResolvedValue({ imageUrl: null, teacherId });
    expect((await GET(request("GET"), context)).status).toBe(404);
  });
});

describe("changing a picture", () => {
  it("stores the new one, then deletes the old one", async () => {
    const response = await PUT(request("PUT", picture(JPEG)), context);

    expect(await response.json()).toEqual({
      success: true,
      data: { image: "/api/recommendations/rec-1/image?v=5" },
    });
    expect(storage.uploadFileToBlob.mock.calls[0][1]).toBe(
      `recommendations/${teacherId}/unique-picture.jpg`,
    );
    expect(storage.deleteFileFromBlob.mock.calls).toEqual([[OLD]]);
  });

  it("keeps the old one when saving fails", async () => {
    db.recommendation.update.mockRejectedValue(new Error("down"));
    expect((await PUT(request("PUT", picture(JPEG)), context)).status).toBe(500);
    expect(storage.deleteFileFromBlob.mock.calls).toEqual([[NEW]]);
  });

  it.each([
    ["nothing", undefined],
    ["an empty file", picture([])],
    ["a web page claiming to be a picture", picture([0x3c, 0x68, 0x74, 0x6d, 0x6c])],
    ["a file that is too large", picture([...JPEG, ...Array(2 * 1024 * 1024).fill(0)])],
  ])("refuses %s", async (_name, file) => {
    expect((await PUT(request("PUT", file), context)).status).toBe(400);
    expect(storage.uploadFileToBlob).not.toHaveBeenCalled();
  });

  it("removes it", async () => {
    expect((await DELETE(request("DELETE"), context)).status).toBe(200);
    expect(db.recommendation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { imageUrl: null } }),
    );
    expect(storage.deleteFileFromBlob).toHaveBeenCalledWith(OLD);
  });

  it("is only for the teacher who owns it", async () => {
    db.recommendation.findFirst.mockResolvedValue(null);
    expect((await PUT(request("PUT", picture(JPEG)), context)).status).toBe(404);
    expect((await DELETE(request("DELETE"), context)).status).toBe(404);
    expect(db.recommendation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "rec-1", teacherId } }),
    );
    vi.mocked(getServerSession).mockResolvedValue(mockStudentSession);
    expect((await PUT(request("PUT", picture(JPEG)), context)).status).toBe(403);
    expect(storage.uploadFileToBlob).not.toHaveBeenCalled();
  });
});
