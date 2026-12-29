"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Plus,
  CheckCircle,
  Trash2,
} from "lucide-react";
import {
  ChecklistRow,
  ChecklistRows,
  isFinished,
} from "@/components/student-checklists/checklist-row";
interface CurriculumSection {
  id: string;
  title: string;
  description?: string;
  category: string;
  sortOrder: number;
  items: Array<{
    id: string;
    title: string;
    description?: string;
    sortOrder: number;
  }>;
}

interface StudentProgress {
  id: string;
  studentId: string;
  curriculumId: string;
  totalItems: number;
  completedItems: number;
  progressPercent: number;
  student?: {
    user: {
      name: string;
      email: string;
    };
  };
  itemProgress?: Array<{
    itemId: string;
    status: string;
  }>;
}

interface Curriculum {
  id: string;
  title: string;
  description?: string;
  level: string;
  isPublished: boolean;
  isActive: boolean;
  sections: CurriculumSection[];
  studentProgress: StudentProgress[];
  createdAt: string;
  updatedAt: string;
}

interface CurriculumListProps {
  userRole: string;
}

/**
 * Teacher Checklist List
 *
 * Note: Displays teacher-created checklists (stored as Curriculum models in database).
 * User-facing language uses "Checklists" for clarity.
 */
export function CurriculumList({ userRole }: CurriculumListProps) {
  const [curriculums, setCurriculums] = useState<Curriculum[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingCurriculum, setDeletingCurriculum] = useState<string | null>(
    null,
  );
  const [showDeleteModal, setShowDeleteModal] = useState<string | null>(null);

  useEffect(() => {
    fetchCurriculums();

    // Refetch when tab becomes visible or window gains focus
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchCurriculums();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", fetchCurriculums);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", fetchCurriculums);
    };
  }, []);

  const fetchCurriculums = async () => {
    try {
      const timestamp = Date.now();
      const response = await fetch(`/api/curriculums?_t=${timestamp}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
        },
      });
      if (response.ok) {
        const data = await response.json();
        console.log("Fetched curriculums from API", {
          count: data.curriculums?.length || 0,
          curriculums: data.curriculums?.map((c: Curriculum) => ({
            id: c.id,
            title: c.title,
            sectionCount: c.sections?.length || 0,
            itemCount:
              c.sections?.reduce(
                (sum: number, s: CurriculumSection) =>
                  sum + (s.items?.length || 0),
                0,
              ) || 0,
          })),
        });
        // API returns { curriculums: [...] }, extract the array
        setCurriculums(data.curriculums || []);
      } else {
        console.error("Failed to fetch curriculums", {
          status: response.status,
          statusText: response.statusText,
        });
      }
    } catch (error) {
      console.error("Error fetching curriculums:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCurriculum = async (
    curriculumId: string,
    curriculumTitle: string,
  ) => {
    setDeletingCurriculum(curriculumId);
    try {
      const response = await fetch(`/api/curriculums/${curriculumId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        console.log("Curriculum deleted successfully", {
          curriculumId,
          curriculumTitle,
        });
        // Remove the curriculum from the local state
        setCurriculums((prev) => prev.filter((c) => c.id !== curriculumId));
      } else {
        const errorData = await response.json();
        console.error("Failed to delete curriculum", {
          status: response.status,
          error: errorData.error,
          curriculumId,
        });
        alert("Failed to delete curriculum. Please try again.");
      }
    } catch (error) {
      console.error("Error deleting curriculum:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        curriculumId,
      });
      alert(
        "An error occurred while deleting the curriculum. Please try again.",
      );
    } finally {
      setDeletingCurriculum(null);
      setShowDeleteModal(null);
    }
  };

  const getItemCount = (curriculum: Curriculum) =>
    curriculum.sections?.reduce(
      (sum, section) => sum + (section.items?.length || 0),
      0,
    ) || 0;

  /** The student's own progress. The API sends each student only theirs. */
  const getOwnProgress = (curriculum: Curriculum) => ({
    completed: curriculum.studentProgress?.[0]?.completedItems ?? 0,
    total: curriculum.studentProgress?.[0]?.totalItems ?? getItemCount(curriculum),
  });

  const getDetail = (curriculum: Curriculum) => {
    const items = getItemCount(curriculum);
    const students = curriculum.studentProgress ?? [];
    const parts = [`${items} ${items === 1 ? "item" : "items"}`];
    if (students.length > 0) {
      const average =
        students.reduce((sum, { progressPercent }) => sum + progressPercent, 0) /
        students.length;
      parts.push(
        `${students.length} ${students.length === 1 ? "student" : "students"}, ${Math.round(average)}% done on average`,
      );
    }
    return parts.join(" • ");
  };

  // Finished checklists go last
  const ordered =
    userRole === "STUDENT"
      ? [...curriculums].sort(
          (a, b) =>
            Number(isFinished(getOwnProgress(a))) -
            Number(isFinished(getOwnProgress(b))),
        )
      : curriculums;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground">Loading checklists...</div>
      </div>
    );
  }

  if (curriculums.length === 0) {
    return (
      <Card className="p-12">
        <div className="text-center space-y-4">
          <CheckCircle className="h-12 w-12 text-muted-foreground mx-auto" />
          <h3 className="text-lg font-semibold">No Checklists Yet</h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            {userRole === "TEACHER"
              ? "Create your first checklist to provide structured learning paths for your students."
              : "Your teacher hasn't created any checklists yet. Check back later!"}
          </p>
          {userRole === "TEACHER" && (
            <Link href="/curriculums/new">
              <Button variant="primary" className="mt-4">
                <Plus className="h-4 w-4 mr-2" />
                Create First Checklist
              </Button>
            </Link>
          )}
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {userRole === "TEACHER" && (
        <div className="flex justify-end">
          <Link href="/curriculums/new">
            <Button variant="primary">
              <Plus className="h-4 w-4 mr-2" />
              New Checklist
            </Button>
          </Link>
        </div>
      )}

      <ChecklistRows>
        {ordered.map((curriculum) => (
          <ChecklistRow
            key={curriculum.id}
            href={`/curriculums/${curriculum.id}`}
            title={curriculum.title}
            description={curriculum.description}
            detail={userRole === "TEACHER" ? getDetail(curriculum) : undefined}
            progress={
              userRole === "STUDENT" ? getOwnProgress(curriculum) : undefined
            }
            action={
              userRole === "TEACHER" && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${curriculum.title}`}
                  className="shrink-0 text-muted-foreground hover:text-red-600 hover:shadow-none"
                  onClick={() => setShowDeleteModal(curriculum.id)}
                  disabled={deletingCurriculum === curriculum.id}
                >
                  <Trash2 />
                </Button>
              )
            }
          />
        ))}
      </ChecklistRows>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-gray-900">
                Delete Checklist
              </h3>
              <p className="text-gray-600">
                Are you sure you want to delete &quot;
                {curriculums.find((c) => c.id === showDeleteModal)?.title}
                &quot;? This action cannot be undone.
                {(() => {
                  const curriculum = curriculums.find(
                    (c) => c.id === showDeleteModal,
                  );
                  const hasProgress =
                    (curriculum?.studentProgress?.length || 0) > 0;
                  return (
                    hasProgress && (
                      <span className="block mt-2 text-amber-600 font-medium">
                        Warning: This checklist has student progress data that
                        will be lost.
                      </span>
                    )
                  );
                })()}
              </p>
            </div>

            <div className="flex gap-3 justify-end">
              <Button
                variant="secondary"
                onClick={() => setShowDeleteModal(null)}
                disabled={deletingCurriculum === showDeleteModal}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  const curriculum = curriculums.find(
                    (c) => c.id === showDeleteModal,
                  );
                  if (curriculum) {
                    handleDeleteCurriculum(curriculum.id, curriculum.title);
                  }
                }}
                disabled={deletingCurriculum === showDeleteModal}
              >
                {deletingCurriculum === showDeleteModal
                  ? "Deleting..."
                  : "Delete Checklist"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
