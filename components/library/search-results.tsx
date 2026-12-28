"use client";

import { useRef, type KeyboardEvent } from "react";
import { Download, Eye, Folder, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { displayPath } from "@/lib/library-paths";
import type { LibraryFileView } from "@/types";
import { categoryConfig, count, fileExtension } from "./library-config";

interface SearchResultsProps {
  query: string;
  /** Null until the first results arrive */
  results: LibraryFileView[] | null;
  failed: boolean;
  onPreview: (file: LibraryFileView) => void;
  onDownload: (file: LibraryFileView) => void;
  onNavigate: (folderId: string | null) => void;
}

export function SearchResults({
  query,
  results,
  failed,
  onPreview,
  onDownload,
  onNavigate,
}: SearchResultsProps) {
  const listRef = useRef<HTMLUListElement>(null);

  const moveBetweenResults = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const titles = [
      ...(listRef.current?.querySelectorAll<HTMLElement>("[data-open]") ?? []),
    ];
    const current = titles.findIndex((title) => title === document.activeElement);
    if (current === -1) return;
    event.preventDefault();
    titles[current + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  };

  const status = failed
    ? "Search isn't working right now. Please try again."
    : results
      ? `${count(results.length, "file")} found`
      : "Searching...";

  return (
    <section aria-label="Search results" className="space-y-4">
      <p role="status" className="text-lg font-semibold text-foreground">
        {status}
      </p>
      {!failed && results?.length === 0 && (
        <Card className="p-8 text-center">
          <Search aria-hidden className="mx-auto mb-4 h-12 w-12 text-neutral-400" />
          <h3 className="mb-2 break-words text-lg font-semibold">
            No files found matching &apos;{query}&apos;
          </h3>
          <p className="text-muted-foreground">
            Try different keywords or browse folders.
          </p>
        </Card>
      )}
      {!failed && !!results?.length && (
        <ul
          ref={listRef}
          onKeyDown={moveBetweenResults}
          className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background"
        >
          {results.map((file) => {
            const Icon = categoryConfig[file.category ?? "OTHER"].icon;
            return (
              <li key={file.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                  <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-open
                        title={file.title}
                        onClick={() => onPreview(file)}
                        className="truncate rounded text-left text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        {file.title}
                      </button>
                      <Badge className="shrink-0 border-neutral-200 bg-neutral-100 text-xs text-neutral-700">
                        {fileExtension(file.fileName)}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      aria-label={`Go to folder ${displayPath(file.folderPath)}`}
                      onClick={() => onNavigate(file.folderId)}
                      className="mt-1 flex max-w-full items-center gap-1 rounded text-left text-xs text-neutral-600 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <Folder aria-hidden className="h-3 w-3 shrink-0" />
                      <span className="truncate">{displayPath(file.folderPath)}</span>
                    </button>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Preview ${file.title}`}
                    onClick={() => onPreview(file)}
                  >
                    <Eye />
                    Preview
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Download ${file.title}`}
                    onClick={() => onDownload(file)}
                  >
                    <Download />
                    Download
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
