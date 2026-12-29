"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { CheckCircle2, Plus } from "lucide-react";
import { ChecklistRow, ChecklistRows, isFinished } from "./checklist-row";
interface ChecklistItem {
  id: string;
  title: string;
  description?: string;
  isCompleted: boolean;
  completedAt?: string;
  dueDate?: string;
  createdAt: string;
}

interface StudentChecklist {
  id: string;
  title: string;
  isActive: boolean;
  items: ChecklistItem[];
  stats: {
    totalItems: number;
    completedItems: number;
    progressPercent: number;
  };
  createdAt: string;
  updatedAt: string;
}

export function StudentChecklistList() {
  const [checklists, setChecklists] = useState<StudentChecklist[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchChecklists();
  }, []);

  // Refetch when page becomes visible (user navigates back)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchChecklists();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", fetchChecklists);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", fetchChecklists);
    };
  }, []);

  const fetchChecklists = async () => {
    try {
      const params = new URLSearchParams();
      // Add timestamp to bypass all caching layers
      params.append("_t", new Date().getTime().toString());

      const response = await fetch(`/api/student-checklists?${params}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
        },
      });
      if (response.ok) {
        const data = await response.json();
        // Handle the correct response structure: { checklists: [...] }
        if (data && Array.isArray(data.checklists)) {
          setChecklists(data.checklists);
        } else if (Array.isArray(data)) {
          // Fallback for direct array response
          setChecklists(data);
        } else {
          console.warn("API returned unexpected data structure for checklists:", {
            data,
          });
          setChecklists([]);
        }
      } else {
        console.error("Failed to fetch checklists:", {
          status: response.status,
          statusText: response.statusText,
        });
        setChecklists([]);
      }
    } catch (error) {
      console.error("Error fetching checklists:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      setChecklists([]); // Ensure we have an array on error
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground">Loading your checklists...</div>
      </div>
    );
  }

  // Ensure checklists is always an array to prevent runtime errors
  const checklistsArray = Array.isArray(checklists) ? checklists : [];

  if (checklistsArray.length === 0) {
    return (
      <Card className="p-12">
        <div className="text-center space-y-4">
          <CheckCircle2 className="h-12 w-12 text-muted-foreground mx-auto" />
          <h3 className="text-lg font-semibold">No Checklists Yet</h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            Create your first personal checklist to track your practice routine,
            repertoire, techniques, and learning progress.
          </p>
          <Link href="/curriculums/my/new">
            <Button variant="primary" className="mt-4">
              <Plus className="h-4 w-4 mr-2" />
              Create Your First Checklist
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  // Finished checklists go last
  const rows = checklistsArray
    .map((checklist) => ({
      ...checklist,
      progress: {
        completed: checklist.stats.completedItems,
        total: checklist.stats.totalItems,
      },
    }))
    .sort(
      (a, b) => Number(isFinished(a.progress)) - Number(isFinished(b.progress)),
    );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button asChild>
          <Link href="/curriculums/my/new">
            <Plus />
            New Checklist
          </Link>
        </Button>
      </div>
      <ChecklistRows>
        {rows.map((checklist) => (
          <ChecklistRow
            key={checklist.id}
            href={`/curriculums/my/${checklist.id}`}
            title={checklist.title}
            description={
              checklist.items.some((item) => item.dueDate)
                ? "Has due dates"
                : undefined
            }
            progress={checklist.progress}
          />
        ))}
      </ChecklistRows>
    </div>
  );
}
