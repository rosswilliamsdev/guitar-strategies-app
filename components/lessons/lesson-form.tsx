"use client";

import { useState, useEffect } from "react";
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
  StudentProfile,
  User,
  StudentProgressItem,
  ProgressSection,
  ProgressItemDetail,
  ChecklistAPIResponse,
} from "@/types";
import { StudentChecklistItem, Lesson } from "@prisma/client";
import { LastLessonSummary } from "@/components/lessons/last-lesson-summary";

interface Attachment {
  id: string;
  originalName: string;
  fileSize: number;
  mimeType: string;
  fileUrl: string;
}

interface InitialData {
  studentId: string;
  notes?: string;
  checklistItems?: string | null;
  existingAttachments?: Attachment[];
  existingLinks?: {
    url: string;
  }[];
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

export function LessonForm({
  lessonId,
  students,
  initialData,
}: LessonFormProps) {
  // a hook allowing you to route to different pages
  const router = useRouter();
  const [studentProgressItems, setStudentProgressItems] = useState<
    StudentProgressItem[]
  >([]);
  const [selectedProgressItems, setSelectedProgressItems] = useState<
    string[]
  >([]);
  const [expandedProgressItemId, setExpandedProgressItemId] = useState<string | null>(
    null,
  );
  const [isChecklistSectionExpanded, setIsChecklistSectionExpanded] =
    useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>("");

  // Last lesson summary state
  const [lastLesson, setLastLesson] = useState<Pick<
    Lesson,
    "id" | "date" | "notes" | "studentId"
  > | null>(null);

  const [formData, setFormData] = useState({
    studentId: initialData?.studentId || "",
    notes: initialData?.notes || "",
    duration: initialData?.duration || 30,
    status: initialData?.status || "COMPLETED",
    version: initialData?.version || 1,
  });

  // File and link management: tracks state of new attachments and links
  // also prepopulates previously added attachments and links when updating previous lessons
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  // TODO: what should this return type be?
  const [existingAttachments, setExistingAttachments] = useState<Attachment[]>(
    initialData?.existingAttachments || [],
  );
  // keeps track of what attachments are removed when editing lessons
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>(
    [],
  );
  // new links, when creating a new lesson
  const [links, setLinks] = useState<string[]>([]);

  const [currentLink, setCurrentLink] = useState("");

  // Initialize existing links for editing, if there are any
  useEffect(() => {
    if (initialData?.existingLinks && initialData.existingLinks.length > 0) {
      const existingUrls = initialData.existingLinks.map(
        //TODO: seems like link should return a string?
        (link: { url: string }) => link.url,
      );
      setLinks(existingUrls);
    }

    // Load previously selected checklist items
    if (initialData?.checklistItems) {
      try {
        const items = JSON.parse(initialData.checklistItems);
        if (Array.isArray(items)) {
          setSelectedProgressItems(items);
        }
      } catch (error) {
        console.error("Error parsing checklist items:", {
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        });
      }
    }
  }, [initialData]);

  // Fetch student's checklists when student is selected
  useEffect(() => {
    const fetchStudentChecklists = async () => {
      if (!formData.studentId) {
        setStudentProgressItems([]);
        setSelectedProgressItems([]);
        return;
      }

      try {
        const response = await fetch(
          `/api/student-checklists?studentId=${formData.studentId}`,
        );

        if (response.ok) {
          const data: ChecklistAPIResponse = await response.json();

          // Transform the checklist data to match the expected format
          const transformedChecklists: StudentProgressItem[] =
            data.checklists?.map((checklist) => ({
              id: checklist.id,
              title: checklist.title,
              createdByRole: checklist.createdByRole || "STUDENT",
              creatorName: checklist.creator?.name || "Unknown",
              sections: [
                {
                  id: "main",
                  title: "Checklist Items",
                  category: "checklist",
                  items:
                    checklist.items?.map((item: StudentChecklistItem) => ({
                      id: item.id,
                      title: item.title,
                      description: item.description ?? undefined,
                      isCompleted: item.isCompleted,
                      completedAt: item.completedAt ?? undefined,
                    })) || [],
                },
              ],
              studentProgress: {
                itemProgress:
                  checklist.items?.map((item: StudentChecklistItem) => ({
                    itemId: item.id,
                    status: item.isCompleted ? "COMPLETED" as const : "NOT_STARTED" as const,
                  })) || [],
              },
            })) || [];

          setStudentProgressItems(transformedChecklists);

          // Auto-select already completed items when checklists load
          const alreadyCompleted = transformedChecklists.flatMap(
            (progressItem: StudentProgressItem) =>
              progressItem.sections.flatMap((section: ProgressSection) =>
                section.items
                  .filter((item: ProgressItemDetail) => {
                    // For student checklists, check isCompleted
                    if (progressItem.createdByRole !== "TEACHER") {
                      return item.isCompleted === true;
                    }
                    // For teacher curriculums, check progress status
                    const progress =
                      progressItem.studentProgress?.itemProgress?.find(
                        (p) => p.itemId === item.id,
                      );
                    return progress?.status === "COMPLETED";
                  })
                  .map((item: ProgressItemDetail) => item.id),
              ),
          );

          // For editing: merge with existing selections from the lesson
          // For new lessons: just use the completed items
          setSelectedProgressItems((prev: string[]) => {
            // If editing and we already loaded lesson's checklist items, keep those too
            if (lessonId && prev.length > 0) {
              return [...new Set([...prev, ...alreadyCompleted])];
            }
            return alreadyCompleted;
          });
        } else {
          const errorData = await response.json();
          console.error("API error:", {
            error:
              errorData instanceof Error
                ? errorData.message
                : String(errorData),
            stack: errorData instanceof Error ? errorData.stack : undefined,
          });
        }
      } catch (error) {
        console.error("Error fetching student checklists:", {
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        });
      }
    };

    fetchStudentChecklists();
  }, [formData.studentId, lessonId]);

  // Separate useEffect for last lesson - ensures it always re-runs when student changes
  useEffect(() => {
    console.log('[LastLesson useEffect] Triggered for studentId:', formData.studentId);

    if (!formData.studentId) {
      console.log('[LastLesson useEffect] No studentId, clearing');
      setLastLesson(null);
      return;
    }

    // Clear immediately when student changes
    console.log('[LastLesson useEffect] Clearing lastLesson state');
    setLastLesson(null);

    let cancelled = false;

    const fetchLastLesson = async () => {
      console.log('[LastLesson fetch] Starting fetch for:', formData.studentId);
      try {
        // Add timestamp to bypass both client and server caching
        const url = `/api/lessons?studentId=${formData.studentId}&status=COMPLETED&limit=1&_t=${Date.now()}`;

        const response = await fetch(url, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
        });

        console.log('[LastLesson fetch] Response:', response.ok, 'cancelled:', cancelled);

        if (!response.ok || cancelled) {
          return;
        }

        const data = await response.json();
        console.log('[LastLesson fetch] Data received:', data.data?.length || 0, 'lessons');

        // Only update if we haven't cancelled (student hasn't changed)
        if (!cancelled && data.data && data.data.length > 0) {
          const lesson = data.data[0];
          console.log('[LastLesson fetch] Setting lesson for student:', lesson.studentId);
          setLastLesson({
            id: lesson.id,
            date: lesson.date,
            notes: lesson.notes,
            studentId: lesson.studentId,
          });
        }
      } catch (error) {
        console.error("Error fetching last lesson:", error);
      }
    };

    fetchLastLesson();

    return () => {
      console.log('[LastLesson cleanup] Cancelling fetch for:', formData.studentId);
      cancelled = true;
    };
  }, [formData.studentId]);

  // File handling
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const validFiles = files.filter((file) => {
      // 10MB limit
      if (file.size > 10 * 1024 * 1024) {
        setError(`File ${file.name} is too large. Maximum size is 10MB.`);
        return false;
      }
      return true;
    });

    setSelectedFiles((prev) => [...prev, ...validFiles]);
    setError("");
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
  const detectLinkType = (url: string) => {
    if (url.includes("youtube.com") || url.includes("youtu.be"))
      return "YOUTUBE";
    if (url.includes("vimeo.com")) return "VIMEO";
    if (url.includes("spotify.com")) return "SPOTIFY";
    return "WEBSITE";
  };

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
    setSelectedProgressItems((prev: string[]) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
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

  const getItemProgress = (itemId: string, progressItem: StudentProgressItem) => {
    return progressItem.studentProgress?.itemProgress?.find(
      (p) => p.itemId === itemId,
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      // Validate required fields
      if (!formData.studentId) {
        setError("Please select a student");
        return;
      }

      // Prepare lesson data
      const submitData = {
        studentId: formData.studentId,
        date: lessonId ? undefined : new Date().toISOString(), // Don't change date when editing
        duration: formData.duration,
        notes: formData.notes || "",
        status: formData.status,
        checklistItems:
          selectedProgressItems.length > 0
            ? JSON.stringify(selectedProgressItems)
            : null,
        version: lessonId ? formData.version : undefined, // Only include version for updates
      };

      const url = lessonId ? `/api/lessons/${lessonId}` : "/api/lessons";
      const method = lessonId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(submitData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save lesson");
      }

      const lessonResponse = await response.json();
      const currentLessonId = lessonId || lessonResponse.lesson?.id;

      if (!currentLessonId) {
        throw new Error("Failed to get lesson ID from response");
      }

      // Upload files if any
      if (selectedFiles.length > 0) {
        console.log(
          `Uploading ${selectedFiles.length} files for lesson ${currentLessonId}`,
        );
        const fileFormData = new FormData();
        selectedFiles.forEach((file) => {
          fileFormData.append("files", file);
          console.log(`Added file: ${file.name}, size: ${file.size}`);
        });

        try {
          const fileResponse = await fetch(
            `/api/lessons/${currentLessonId}/attachments`,
            {
              method: "POST",
              body: fileFormData,
            },
          );

          if (!fileResponse.ok) {
            const errorData = await fileResponse.json();
            console.error("File upload failed:", {
              error:
                errorData instanceof Error
                  ? errorData.message
                  : String(errorData),
              stack: errorData instanceof Error ? errorData.stack : undefined,
            });
            throw new Error(
              `File upload failed: ${errorData.error || "Unknown error"}`,
            );
          }

          const fileResult = await fileResponse.json();
          console.log("Files uploaded successfully:", fileResult);
        } catch (fileError) {
          console.error("File upload error:", {
            error:
              fileError instanceof Error
                ? fileError.message
                : String(fileError),
            stack: fileError instanceof Error ? fileError.stack : undefined,
          });
          // Don't fail the entire save, but show a warning
          setError(
            `Lesson saved but file upload failed: ${
              fileError instanceof Error ? fileError.message : "Unknown error"
            }`,
          );
        }
      }

      // Handle removed attachments when editing
      if (lessonId && removedAttachmentIds.length > 0) {
        console.log(`Removing ${removedAttachmentIds.length} attachments`);
        try {
          // Delete each attachment individually
          for (const attachmentId of removedAttachmentIds) {
            const removeResponse = await fetch(
              `/api/lessons/${currentLessonId}/attachments/${attachmentId}`,
              {
                method: "DELETE",
              },
            );

            if (!removeResponse.ok) {
              const errorData = await removeResponse.json();
              console.error("Failed to remove attachment:", {
                error:
                  errorData instanceof Error
                    ? errorData.message
                    : String(errorData),
                stack: errorData instanceof Error ? errorData.stack : undefined,
                attachmentId,
              });
            } else {
              console.log("Attachment removed successfully:", { attachmentId });
            }
          }
        } catch (removeError) {
          console.error("Error removing attachments:", {
            error:
              removeError instanceof Error
                ? removeError.message
                : String(removeError),
            stack: removeError instanceof Error ? removeError.stack : undefined,
          });
        }
      }

      // Handle links - use PUT for editing, POST for new lessons
      if (lessonId) {
        // Editing lesson - replace all links
        const linksData = links.map((url) => ({
          title: "Resource Link",
          url: url,
          description: null,
          linkType: detectLinkType(url),
        }));

        const linksResponse = await fetch("/api/lessons/links", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            lessonId: currentLessonId,
            links: linksData,
          }),
        });

        if (!linksResponse.ok) {
          const errorData = await linksResponse.json();
          console.error("Failed to update links:", {
            error:
              errorData instanceof Error
                ? errorData.message
                : String(errorData),
            stack: errorData instanceof Error ? errorData.stack : undefined,
          });
        }
      } else if (links.length > 0) {
        // Creating new lesson - add all links
        const linksData = links.map((url) => ({
          title: "Resource Link",
          url: url,
          description: null,
          lessonId: currentLessonId,
          linkType: detectLinkType(url),
        }));

        const linksResponse = await fetch("/api/lessons/links", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ links: linksData }),
        });

        if (!linksResponse.ok) {
          const errorData = await linksResponse.json();
          console.error("Failed to save links:", {
            error:
              errorData instanceof Error
                ? errorData.message
                : String(errorData),
            stack: errorData instanceof Error ? errorData.stack : undefined,
          });
        }
      }

      // Update progress items as completed
      if (selectedProgressItems.length > 0) {
        for (const itemId of selectedProgressItems) {
          try {
            // Find which progress item contains this item
            const progressItem = studentProgressItems.find((item) =>
              item.sections.some((s) => s.items.some((i) => i.id === itemId)),
            );

            if (progressItem) {
              // Check if it's a teacher-created curriculum or student checklist
              if (progressItem.createdByRole === "TEACHER") {
                // Update curriculum item progress
                const response = await fetch("/api/curriculums/progress", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    studentId: formData.studentId,
                    curriculumId: progressItem.id,
                    itemId: itemId,
                    status: "COMPLETED",
                  }),
                });

                if (!response.ok) {
                  const errorData = await response.json();
                  console.error("Failed to update curriculum item", {
                    itemId,
                    curriculumId: progressItem.id,
                    status: response.status,
                    error: errorData,
                  });
                }
              } else {
                // Update student checklist item
                const response = await fetch(
                  `/api/student-checklists/items/${itemId}`,
                  {
                    method: "PUT",
                    headers: {
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      isCompleted: true,
                      // Note: completedAt is set automatically by the API when isCompleted is true
                    }),
                  },
                );

                if (!response.ok) {
                  const errorData = await response.json();
                  console.error("Failed to update checklist item", {
                    itemId,
                    checklistId: progressItem.id,
                    status: response.status,
                    error: errorData,
                  });
                }
              }
            } else {
              console.error("Could not find progress item for item", {
                itemId,
              });
            }
          } catch (progressError) {
            console.error("Error updating progress item:", {
              itemId,
              error:
                progressError instanceof Error
                  ? progressError.message
                  : String(progressError),
              stack:
                progressError instanceof Error
                  ? progressError.stack
                  : undefined,
            });
            // Continue to next item even if this one fails
          }
        }
      }

      // Send lesson completion email after all uploads are complete
      // Only send for new lessons (not edits)
      if (!lessonId && currentLessonId) {
        try {
          console.log("Sending lesson completion email", {
            lessonId: currentLessonId,
          });

          const emailResponse = await fetch(
            `/api/lessons/${currentLessonId}/send-email`,
            {
              method: "POST",
            },
          );

          if (emailResponse.ok) {
            console.log("Lesson completion email sent successfully", {
              lessonId: currentLessonId,
            });
          } else {
            // Log error but don't block the redirect
            const errorData = await emailResponse.json();
            console.error("Failed to send lesson completion email", {
              lessonId: currentLessonId,
              error: errorData.error || "Unknown error",
            });
          }
        } catch (emailError) {
          // Log error but don't block the redirect
          console.error("Error sending lesson completion email", {
            lessonId: currentLessonId,
            error:
              emailError instanceof Error
                ? emailError.message
                : String(emailError),
          });
        }
      }

      // Success - use soft navigation (API already revalidated caches)
      if (lessonId) {
        router.push(`/lessons/${lessonId}`);
      } else {
        router.push("/lessons");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    if (lessonId) {
      router.push(`/lessons/${lessonId}`);
    } else {
      router.push("/lessons");
    }
  };

  return (
    <Card className="p-8 max-w-4xl mx-auto">
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Student Selection */}
        <div>
          <Label htmlFor="student">Student *</Label>
          <Select
            value={formData.studentId}
            onValueChange={(value) =>
              setFormData({ ...formData, studentId: value })
            }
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
        {lastLesson && lastLesson.studentId === formData.studentId && (
          <div className="mt-4 mb-4">
            <LastLessonSummary lesson={lastLesson} />
          </div>
        )}

        {/* Practice Progress */}
        {formData.studentId && studentProgressItems.length > 0 && (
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
                      : `${studentProgressItems.length} item${
                          studentProgressItems.length === 1 ? "" : "s"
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
                  {studentProgressItems.map((progressItem) => {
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
                            {progressItem.creatorName && (
                              <p className="text-xs text-muted-foreground mb-3">
                                Created by {progressItem.creatorName}
                              </p>
                            )}
                            <div className="space-y-3">
                              {progressItem.sections.map((section) => (
                                <div key={section.id}>
                                  <h5 className="font-medium text-xs text-muted-foreground mb-2 uppercase tracking-wide">
                                    {section.title}
                                  </h5>
                                  <div className="space-y-1.5 ml-2">
                                    {section.items.map((item) => {
                                      const progress = getItemProgress(
                                        item.id,
                                        progressItem,
                                      );
                                      const isCompleted =
                                        progress?.status === "COMPLETED" ||
                                        (item as StudentChecklistItem)
                                          ?.isCompleted;
                                      const isSelected =
                                        selectedProgressItems.includes(
                                          item.id,
                                        );

                                      // For teacher curricula: show strikethrough when selected
                                      // For student checklists: show strikethrough when completed AND selected
                                      const shouldShowStrikethrough =
                                        isTeacherCreated
                                          ? isSelected
                                          : isCompleted && isSelected;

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
                                </div>
                              ))}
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
                setFormData({ ...formData, notes: content })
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
                    className="flex items-center justify-between gap-3 p-3 bg-muted rounded-lg"
                  >
                    <div className="flex min-w-0 items-center space-x-3 flex-1">
                      <LinkIcon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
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
                    className="flex items-center justify-between gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg"
                  >
                    <div className="flex min-w-0 items-center space-x-3">
                      <FileText className="h-4 w-4 flex-shrink-0 text-blue-600" />
                      <div className="min-w-0 break-words">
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
                    className="flex items-center justify-between gap-3 p-3 bg-muted rounded-lg"
                  >
                    <div className="flex min-w-0 items-center space-x-3">
                      <FileText className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                      <div className="min-w-0 break-words">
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

        <div className="flex flex-wrap justify-end gap-4">
          <Button
            type="button"
            variant="secondary"
            onClick={handleCancel}
            disabled={isLoading}
          >
            <X className="h-4 w-4 mr-2" />
            Cancel
          </Button>
          <Button type="submit" disabled={isLoading}>
            <Save className="h-4 w-4 mr-2" />
            {isLoading
              ? "Saving..."
              : lessonId
                ? "Update Lesson"
                : "Save Lesson"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
