"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { CATEGORIES } from "./categories";
import { RecommendationRow, type RecommendationItem } from "./recommendation-row";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
interface RecommendationsListProps {
  items: RecommendationItem[];
  /** Shows the buttons to add, edit and delete */
  canManage?: boolean;
  /** Shown when there are no recommendations at all */
  emptyMessage: string;
}

export function RecommendationsList({
  items,
  canManage = false,
  emptyMessage,
}: RecommendationsListProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedPriority, setSelectedPriority] = useState<string>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    setConfirmDeleteId(null);
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/recommendations/${id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        // The API route's revalidatePath() doesn't update a page that is already open
        router.refresh();
      } else {
        throw new Error("Failed to delete recommendation");
      }
    } catch (error) {
      console.error("Error deleting recommendation:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      setErrorMessage("Failed to delete the recommendation. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.description.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCategory =
        selectedCategory === "all" || item.category === selectedCategory;
      const matchesPriority =
        selectedPriority === "all" ||
        item.priority.toString() === selectedPriority;

      return matchesSearch && matchesCategory && matchesPriority;
    });
  }, [items, searchTerm, selectedCategory, selectedPriority]);

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search"
                aria-label="Search recommendations"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:flex">
            <Select
              value={selectedCategory}
              onValueChange={setSelectedCategory}
            >
              <SelectTrigger className="lg:w-52">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {Object.entries(CATEGORIES).map(([category, { label }]) => (
                  <SelectItem key={category} value={category}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedPriority}
              onValueChange={setSelectedPriority}
            >
              <SelectTrigger className="lg:w-52">
                <SelectValue placeholder="All Priorities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                <SelectItem value="5">Essential</SelectItem>
                <SelectItem value="4">High Priority</SelectItem>
                <SelectItem value="3">Recommended</SelectItem>
                <SelectItem value="2">Optional</SelectItem>
                <SelectItem value="1">Consider Later</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Results */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="text-lg font-semibold text-foreground">
            {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "Recommendation" : "Recommendations"}
          </h2>
          {canManage && (
            <Button asChild>
              <Link href="/recommendations/new">
                <Plus />
                New Recommendation
              </Link>
            </Button>
          )}
        </div>

        {filteredItems.length === 0 ? (
          <Card className="p-8 text-center">
            <Package className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">
              No recommendations found
            </h3>
            <p className="text-muted-foreground">
              {items.length === 0
                ? emptyMessage
                : "Try adjusting your search or filter criteria."}
            </p>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y">
              {filteredItems.map((item) => (
                <RecommendationRow
                  key={item.id}
                  item={item}
                  actions={
                    canManage && (
                      <>
                        <Button asChild variant="ghost" size="icon">
                          <Link
                            href={`/recommendations/${item.id}/edit`}
                            aria-label={`Edit ${item.title}`}
                          >
                            <Pencil />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-red-600"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => setConfirmDeleteId(item.id)}
                          disabled={isDeleting}
                        >
                          <Trash2 />
                        </Button>
                      </>
                    )
                  }
                />
              ))}
            </ul>
          </Card>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!confirmDeleteId}
        onOpenChange={() => setConfirmDeleteId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Recommendation</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this recommendation? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmDeleteId(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant={'destructive'}
              onClick={() => confirmDeleteId && handleDelete(confirmDeleteId)}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Error Dialog */}
      <Dialog open={!!errorMessage} onOpenChange={() => setErrorMessage(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-500" />
              Error
            </DialogTitle>
            <DialogDescription className="text-foreground">
              {errorMessage}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setErrorMessage(null)}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
