import { Skeleton, SkeletonTable } from "@/components/ui/skeleton";

export default function LibraryLoading() {
  return (
    <div
      role="status"
      aria-label="Loading library"
      className="container mx-auto px-4 py-8 space-y-8"
    >
      <Skeleton className="h-9 w-64 max-w-full" />
      <Skeleton className="h-20 w-full" />
      <SkeletonTable rows={6} columns={3} />
    </div>
  );
}
