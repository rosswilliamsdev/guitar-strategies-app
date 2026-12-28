"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  Save,
  X,
  Link as LinkIcon,
  FileText,
  Trash2,
  ExternalLink,
} from "lucide-react";
import type {
  LessonFormAttachment,
  LessonFormLink,
  StudentProfile,
  User,
} from "@/types";
import { LastLessonSummary } from "@/components/lessons/last-lesson-summary";
import { useLastLesson, useStudentChecklists } from "@/hooks/use-lesson-form-data";
import { useToast } from "@/hooks/use-toast";
import {
  RequestError,
  getItemsToComplete,
  getSelectedItemIds,
  saveLesson,
  sendLessonEmail,
  type SavedLesson,
} from "@/lib/lesson-save";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

interface InitialData {
  studentId: string;
  notes?: string;
  checklistItems?: string | null;
  existingAttachments?: LessonFormAttachment[];
  existingLinks?: LessonFormLink[];
  duration?: number;
  status?: string;
  version?: number;
}

interface LessonFormProps {
  teacherId: string;
  students: (StudentProfile & { user: User })[];
  lessonId?: string;
  initialData?: InitialData;
}

/** The practice items stored on a lesson as a JSON list of IDs */
function parseItemIds(checklistItems: string | null | undefined): string[] {
  if (!checklistItems) return [];
  try {
    const ids: unknown = JSON.parse(checklistItems);
    return Array.isArray(ids)
      ? ids.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function LessonForm({
  lessonId,
  students,
  initialData,
}: LessonFormProps) {
  // a hook allowing you to route to different pages
  const router = useRouter();
  const { toast } = useToast();
  // The teacher's own ticks and unticks, by practice item ID
  const [progressChanges, setProgressChanges] = useState<
    Record<string, boolean>
  >({});
  const [expandedProgressItemId, setExpandedProgressItemId] = useState<string | null>(
    null,
  );
  const [isChecklistSectionExpanded, setIsChecklistSectionExpanded] =
    useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>("");
  // What went wrong after the lesson itself was saved
  const [saveProblems, setSaveProblems] = useState<string[]>([]);

  // Set once the lesson exists, so saving again updates it
  const [savedLesson, setSavedLesson] = useState<SavedLesson | undefined>(
    lessonId
      ? {
          id: lessonId,
          version: initialData?.version ?? 1,
          links: initialData?.existingLinks ?? [],
        }
      : undefined,
  );

  const [formData, setFormData] = useState({
    studentId: initialData?.studentId || "",
    notes: initialData?.notes || "",
    duration: initialData?.duration || 30,
    status: initialData?.status || "COMPLETED",
  });

  // File and link management: tracks state of new attachments and links
  // also prepopulates previously added attachments and links when updating previous lessons
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<
    LessonFormAttachment[]
  >(initialData?.existingAttachments || []);
  // keeps track of what attachments are removed when editing lessons
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>(
    [],
  );
  const [links, setLinks] = useState<string[]>(
    initialData?.existingLinks?.map((link) => link.url) ?? [],
  );

  const [currentLink, setCurrentLink] = useState("");

  const { data: lastLesson } = useLastLesson(formData.studentId);
  const checklistsQuery = useStudentChecklists(formData.studentId);
  const checklists = checklistsQuery.data ?? [];
  const selectedProgressItems = getSelectedItemIds(
    // The lesson's saved items belong to the student it was saved with
    formData.studentId === initialData?.studentId
      ? parseItemIds(initialData.checklistItems)
      : [],
    checklists,
    progressChanges,
  );

  const handleStudentChange = (studentId: string) => {
    setFormData((prev) => ({ ...prev, studentId }));
    setProgressChanges({});
  };

  // File handling
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const tooLarge = files.filter((file) => file.size > MAX_FILE_SIZE);

    setSelectedFiles((prev) => [
      ...prev,
      ...files.filter((file) => file.size <= MAX_FILE_SIZE),
    ]);
    setError(
      tooLarge.length > 0
        ? `Too large to attach: ${tooLarge.map((file) => file.name).join(", ")}. The maximum size is 10MB.`
        : "",
    );
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const removeExistingAttachment = (attachmentId: string) => {
    setExistingAttachments((prev) =>
      prev.filter((att) => att.id !== attachmentId),
    );
    setRemovedAttachmentIds((prev) => [...prev, attachmentId]);
  };

  // Link handling
  const addLink = () => {
    if (!currentLink.trim()) {
      setError("Please enter a URL");
      return;
    }

    // Basic URL validation
    try {
      new URL(currentLink);
    } catch {
      setError("Please enter a valid URL");
      return;
    }

    setLinks((prev) => [...prev, currentLink.trim()]);
    setCurrentLink("");
    setError("");
  };

  const removeLink = (index: number) => {
    setLinks((prev) => prev.filter((_, i) => i !== index));
  };

  // Progress item handling
  const toggleProgressItem = (itemId: string) => {
    const isSelected = selectedProgressItems.includes(itemId);
    setProgressChanges((prev) => ({ ...prev, [itemId]: !isSelected }));
  };

  // Progress item expansion handling
  const toggleProgressItemExpansion = (progressItemId: string) => {
    setExpandedProgressItemId((prev) =>
      prev === progressItemId ? null : progressItemId,
    );
  };

  const toggleChecklistSection = () => {
    setIsChecklistSectionExpanded((prev) => !prev);
  };

  // Emails the student if this form created the lesson, then leaves the form
  const finish = async (savedId: string) => {
    if (!lessonId) {
      try {
        await sendLessonEmail(savedId);
      } catch {
        toast.error(
          "The lesson was saved, but the email to the student wasn't sent.",
        );
      }
    }
    router.push(lessonId ? `/lessons/${lessonId}` : "/lessons");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.studentId) {
      setError("Please select a student");
      return;
    }

    setIsLoading(true);
    setError("");
    setSaveProblems([]);

    try {
      const result = await saveLesson({
        saved: savedLesson,
        fields: {
          ...formData,
          checklistItems:
            selectedProgressItems.length > 0
              ? JSON.stringify(selectedProgressItems)
              : null,
        },
        links,
        attachments: existingAttachments,
        removedAttachmentIds,
        files: selectedFiles,
        progress: getItemsToComplete(checklists, selectedProgressItems),
      });

      if (result.problems.length === 0) {
        // Stays loading until the next page opens, so it can't be saved twice
        await finish(result.saved.id);
        return;
      }

      // Keep only what's left to do, so saving again finishes the job
      setSavedLesson(result.saved);
      setLinks(result.links);
      setExistingAttachments(result.attachments);
      setRemovedAttachmentIds(result.removedAttachmentIds);
      setSelectedFiles(result.files);
      setSaveProblems(result.problems);
    } catch (cause) {
      setError(
        cause instanceof RequestError
          ? cause.message
          : "Something went wrong. Please try again.",
      );
    }
    setIsLoading(false);
  };

  // True when this form created the lesson but couldn't save all of it
  const isPartlySaved = !lessonId && savedLesson !== undefined;

  const handleCancel = async () => {
    if (isPartlySaved) {
      setIsLoading(true);
      await finish(savedLesson.id);
    } else {
      router.push(lessonId ? `/lessons/${lessonId}` : "/lessons");
    }
  };

  return (
    <Card className="p-8 max-w-4xl mx-auto">
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Student Selection */}
        <div>
          <Label htmlFor="student">Student *</Label>
          <Select
            value={formData.studentId}
            onValueChange={handleStudentChange}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="Select a student" />
            </SelectTrigger>
            <SelectContent>
              {students.map((student) => (
                <SelectItem key={student.id} value={student.id}>
                  {student.user.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground mt-1">
            Choose which student this lesson is for
          </p>
        </div>

        {/* Last Lesson Summary */}
        {lastLesson && (
          <div className="mt-4 mb-4">
            <LastLessonSummary lesson={lastLesson} />
          </div>
        )}

        {checklistsQuery.isError && (
          <div role="alert" className="flex items-center gap-3 text-sm text-red-700">
            <span>Practice progress couldn&apos;t be loaded.</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => checklistsQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        )}

        {/* Practice Progress */}
        {formData.studentId && checklists.length > 0 && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={toggleChecklistSection}
              className="flex items-center justify-between w-full p-2 -m-2 hover:bg-muted/30 rounded-lg transition-colors group"
            >
              <div className="flex items-center space-x-2">
                <svg
                  className={`w-4 h-4 transition-transform ${
                    isChecklistSectionExpanded ? "rotate-90" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
                <div className="text-left">
                  <Label className="text-base font-semibold cursor-pointer">
                    Practice Progress
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isChecklistSectionExpanded
                      ? "Check off items the student practiced or completed during this lesson"
                      : `${checklists.length} item${
                          checklists.length === 1 ? "" : "s"
                        } available`}
                  </p>
                </div>
              </div>
              {selectedProgressItems.length > 0 && (
                <span className="px-2 py-1 text-xs bg-turquoise-100 text-turquoise-700 rounded-full border border-turquoise-200">
                  {selectedProgressItems.length} item
                  {selectedProgressItems.length === 1 ? "" : "s"} checked
                </span>
              )}
            </button>

            {isChecklistSectionExpanded && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {checklists.map((progressItem) => {
                    const isTeacherCreated =
                      progressItem.createdByRole === "TEACHER";
                    const isExpanded = expandedProgressItemId === progressItem.id;
                    return (
                      <Card
                        key={progressItem.id}
                        className={`p-4 ${
                          isTeacherCreated
                            ? "border-turquoise-200 bg-turquoise-50"
                            : "border-neutral-200 bg-white"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            toggleProgressItemExpansion(progressItem.id)
                          }
                          className="flex items-center justify-between w-full mb-3 p-1 -m-1 hover:bg-black/5 rounded transition-colors group"
                        >
                          <div className="flex items-center space-x-2">
                            <svg
                              className={`w-4 h-4 transition-transform ${
                                isExpanded ? "rotate-90" : ""
                              }`}
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M9 5l7 7-7 7"
                              />
                            </svg>
                            <h4 className="font-semibold text-sm cursor-pointer">
                              {progressItem.title}
                            </h4>
                          </div>
                          <span
                            className={`px-2 py-1 text-xs rounded-full ${
                              isTeacherCreated
                                ? "bg-turquoise-100 text-turquoise-700 border border-turquoise-200"
                                : "bg-neutral-100 text-neutral-600 border border-neutral-200"
                            }`}
                          >
                            {isTeacherCreated ? "👨‍🏫 Teacher" : "🎸 Student"}
                          </span>
                        </button>
                        {isExpanded && (
                          <>
                            {progressItem.creator && (
                              <p className="text-xs text-muted-foreground mb-3">
                                Created by {progressItem.creator.name}
                              </p>
                            )}
                            <h5 className="font-medium text-xs text-muted-foreground mb-2 uppercase tracking-wide">
                              Checklist Items
                            </h5>
                            <div className="space-y-1.5 ml-2">
                              {progressItem.items.map((item) => {
                                const isSelected =
                                  selectedProgressItems.includes(item.id);

                                // For teacher curricula: show strikethrough when selected
                                // For student checklists: show strikethrough when completed AND selected
                                const shouldShowStrikethrough =
                                  isSelected &&
                                  (isTeacherCreated || item.isCompleted);

                                return (
                                  <label
                                    key={item.id}
                                    className="flex items-center space-x-2 cursor-pointer hover:bg-muted/50 p-1 rounded"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() =>
                                        toggleProgressItem(item.id)
                                      }
                                      className="h-4 w-4 text-primary focus:ring-primary border-gray-300 rounded"
                                    />
                                    <span
                                      className={`text-sm flex-1 ${
                                        shouldShowStrikethrough
                                          ? "line-through text-muted-foreground"
                                          : ""
                                      }`}
                                    >
                                      {item.title}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </Card>
                    );
                  })}
                </div>

                {selectedProgressItems.length > 0 && (
                  <div className="p-3 bg-turquoise-50 border border-turquoise-200 rounded-lg">
                    <p className="text-sm text-turquoise-700">
                      <span className="font-semibold">
                        {selectedProgressItems.length}
                      </span>{" "}
                      practice item(s) will be marked as completed when you
                      save this lesson.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Lesson Notes */}
        <div className="space-y-3">
          <div>
            <Label htmlFor="notes">Lesson Notes</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-3">
              Record what happened during the lesson (optional but recommended)
            </p>
          </div>
          <div className="w-full">
            <RichTextEditor
              content={formData.notes}
              onChange={(content) =>
                setFormData((prev) => ({ ...prev, notes: content }))
              }
              placeholder="What did you work on in this lesson? Techniques practiced, songs played, progress notes..."
              className="min-h-[150px] w-full"
            />
          </div>
        </div>

        {/* Links */}
        <div className="space-y-3">
          <div>
            <Label>Links (Optional)</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-3">
              Add YouTube videos, websites, or other resource URLs
            </p>
          </div>

          <div className="space-y-4">
            {/* Add Link Input */}
            <div className="flex gap-2">
              <Input
                type="url"
                value={currentLink}
                onChange={(e) => setCurrentLink(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className="flex-1"
                onKeyPress={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  }
                }}
              />
              <Button
                type="button"
                onClick={addLink}
                variant="secondary"
                disabled={!currentLink.trim()}
              >
                <LinkIcon className="h-4 w-4 mr-2" />
                Add
              </Button>
            </div>

            {/* Added Links List */}
            {links.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">Added Links:</Label>
                {links.map((link, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-muted rounded-lg"
                  >
                    <div className="flex items-center space-x-3 flex-1">
                      <LinkIcon className="h-4 w-4 text-muted-foreground" />
                      <p className="text-sm truncate">{link}</p>
                    </div>
                    <div className="flex space-x-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => window.open(link, "_blank")}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => removeLink(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* File Attachments */}
        <div className="space-y-3">
          <div>
            <Label>File Attachments (Optional)</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-3">
              Attach PDFs, images, audio files, or other lesson materials
            </p>
          </div>

          <div className="space-y-4">
            {/* File Upload */}
            <div>
              <Input
                type="file"
                onChange={handleFileChange}
                multiple
                accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.gif,.mp3,.wav,.m4a"
                className="cursor-pointer"
              />
            </div>

            {/* Existing Attachments */}
            {existingAttachments.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  Current Attachments:
                </Label>
                {existingAttachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg"
                  >
                    <div className="flex items-center space-x-3">
                      <FileText className="h-4 w-4 text-blue-600" />
                      <div>
                        <p className="text-sm font-medium">
                          {attachment.originalName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {(attachment.fileSize / 1024 / 1024).toFixed(2)} MB •{" "}
                          {attachment.mimeType}
                        </p>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          window.open(attachment.fileUrl, "_blank")
                        }
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => removeExistingAttachment(attachment.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Selected Files List */}
            {selectedFiles.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  New Files to Upload:
                </Label>
                {selectedFiles.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-muted rounded-lg"
                  >
                    <div className="flex items-center space-x-3">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => removeFile(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Next to the buttons, where the teacher is looking when saving */}
        {error && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2"
          >
            <AlertCircle className="h-5 w-5 text-red-500" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        {saveProblems.length > 0 && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2"
          >
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
            <div className="text-red-700">
              <p>The lesson was saved, but some of it wasn&apos;t:</p>
              <ul className="list-disc pl-5 mt-1">
                {saveProblems.map((problem, index) => (
                  <li key={index}>{problem}</li>
                ))}
              </ul>
              {isPartlySaved && (
                <p className="mt-2">
                  The student gets their lesson email when you save again or
                  finish without these.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end space-x-4">
          <Button
            type="button"
            variant="secondary"
            onClick={handleCancel}
            disabled={isLoading}
          >
            <X className="h-4 w-4 mr-2" />
            {isPartlySaved ? "Finish Without These" : "Cancel"}
          </Button>
          <Button type="submit" disabled={isLoading}>
            <Save className="h-4 w-4 mr-2" />
            {isLoading
              ? "Saving..."
              : saveProblems.length > 0
                ? "Try Again"
                : lessonId
                  ? "Update Lesson"
                  : "Save Lesson"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
