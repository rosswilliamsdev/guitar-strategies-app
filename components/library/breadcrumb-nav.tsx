import { ChevronRight } from "lucide-react";
import type { LibraryFolderView } from "@/types";
import type { LibraryMove } from "./use-library-move";

interface BreadcrumbNavProps {
  /** From the top level down to the current folder */
  trail: Pick<LibraryFolderView, "id" | "name">[];
  onNavigate: (folderId: string | null) => void;
  dropTarget: LibraryMove["dropTarget"];
}

/** Shows where the current folder is. Scrolls sideways when it doesn't fit. */
export function BreadcrumbNav({
  trail,
  onNavigate,
  dropTarget,
}: BreadcrumbNavProps) {
  const crumbs = [{ id: null, name: "Library" }, ...trail];

  return (
    <nav aria-label="Folder path" className="min-w-0 overflow-x-auto">
      <ol className="flex items-center gap-1 whitespace-nowrap text-sm">
        {crumbs.map(({ id, name }, index) => {
          const isCurrent = index === crumbs.length - 1;
          return (
            <li key={id ?? "root"} className="flex items-center gap-1">
              {index > 0 && (
                <ChevronRight
                  aria-hidden
                  className="h-4 w-4 shrink-0 text-neutral-400"
                />
              )}
              <button
                type="button"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => onNavigate(id)}
                {...dropTarget(id)}
                className={`min-h-11 rounded px-1.5 py-1 md:min-h-0 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[drop-target=over]:bg-primary/20 data-[drop-target=over]:ring-2 data-[drop-target=over]:ring-inset data-[drop-target=over]:ring-primary ${
                  isCurrent
                    ? "font-semibold text-foreground"
                    : "text-neutral-600 hover:text-foreground"
                }`}
              >
                {name}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
