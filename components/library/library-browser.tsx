"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Files,
  Filter,
  FolderOpen,
  FolderPlus,
  FolderUp,
  Plus,
  Upload,
} from "lucide-react";
import {
  ActionMenu,
  positionBelow,
  type MenuPosition,
} from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { folderTrail } from "@/lib/library-paths";
import type { LibraryFileView, LibraryFolderView } from "@/types";
import { BreadcrumbNav } from "./breadcrumb-nav";
import { FilePreviewModal } from "./file-preview-modal";
import { FolderMoveModal } from "./folder-move-modal";
import { FolderNameModal } from "./folder-create-modal";
import {
  categoryConfig,
  contentsHeadingProps,
  downloadLibraryFile,
  folderUrl,
  recoverFocus,
} from "./library-config";
import { LibraryList } from "./library-list";
import { rememberFolders } from "./missing-folder";
import { SearchBox } from "./search-box";
import { SearchResults } from "./search-results";
import { useLibraryMove, type LibrarySelection } from "./use-library-move";

const MIN_QUERY_LENGTH = 2;
const SEARCH_DELAY_MS = 300;
const DEEP_FOLDER_LEVEL = 4;

interface LibraryBrowserProps {
  /** Every folder in the library */
  folders: LibraryFolderView[];
  /** The files in the current folder */
  files: LibraryFileView[];
  /** Null at the top level */
  currentFolderId: string | null;
  canManage: boolean;
}

/** Searches the whole library shortly after typing stops. The last search wins. */
function useLibrarySearch(query: string) {
  const [state, setState] = useState<{
    results: LibraryFileView[] | null;
    failed: boolean;
    loading: boolean;
  }>({ results: null, failed: false, loading: false });

  useEffect(() => {
    if (query.length < MIN_QUERY_LENGTH) {
      setState({ results: null, failed: false, loading: false });
      return;
    }
    setState((previous) => ({
      // Keep old matches on screen, but not an old "nothing found"
      results: previous.results?.length ? previous.results : null,
      failed: false,
      loading: true,
    }));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/library/search?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Search failed");
        const { data } = await response.json();
        if (controller.signal.aborted) return;
        setState({ results: data.results, failed: false, loading: false });
      } catch {
        if (controller.signal.aborted) return;
        setState({ results: null, failed: true, loading: false });
      }
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return state;
}

export function LibraryBrowser({
  folders,
  files,
  currentFolderId,
  canManage,
}: LibraryBrowserProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isNavigating, startNavigation] = useTransition();
  const [searchText, setSearchText] = useState("");
  const [category, setCategory] = useState("all");
  const [instrument, setInstrument] = useState("all");
  const [newMenu, setNewMenu] = useState<MenuPosition | null>(null);
  const [nameModal, setNameModal] = useState<{
    key: number;
    folder?: LibraryFolderView;
  } | null>(null);
  const lastModalKey = useRef(0);
  const [previewFile, setPreviewFile] = useState<LibraryFileView | null>(null);

  const [toMove, setToMove] = useState<LibrarySelection | null>(null);
  const libraryMove = useLibraryMove(folders);

  const query = searchText.trim();
  const isSearching = query.length >= MIN_QUERY_LENGTH;
  const search = useLibrarySearch(query);

  const trail = folderTrail(folders, currentFolderId);
  const subfolders = folders.filter(
    (folder) => folder.parentId === currentFolderId,
  );
  const isFiltered = category !== "all" || instrument !== "all";
  const matchesFilters = (file: LibraryFileView) =>
    (category === "all" || file.category === category) &&
    (instrument === "all" || file.instrument === instrument);
  const visibleFiles = files.filter(matchesFilters);

  useEffect(() => rememberFolders(folders), [folders]);

  // Opening or deleting a folder removes the row that had focus
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) recoverFocus();
    hasMounted.current = true;
  }, [folders, files]);

  const navigate = (folderId: string | null) => {
    setSearchText("");
    startNavigation(() => router.push(folderUrl("/library", folderId)));
  };

  const download = async (file: LibraryFileView) => {
    try {
      await downloadLibraryFile(file.id);
    } catch {
      toast.error(`Couldn't download "${file.title}"`, "Please try again.");
    }
  };

  // A new key each time, so this works while the last one is still closing
  const openNameModal = (folder?: LibraryFolderView) =>
    setNameModal({ key: ++lastModalKey.current, folder });
  const createFolder = () => openNameModal();
  const uploadUrl = folderUrl("/library/upload", currentFolderId);
  const isLibraryEmpty =
    !currentFolderId && folders.length === 0 && files.length === 0;

  const emptyState = isFiltered
    ? {
        title: "No resources found",
        text: "Try adjusting your filters.",
      }
    : isLibraryEmpty
      ? {
          title: canManage ? "Your library is empty" : "No resources yet",
          text: canManage
            ? "Create folders to organize your library, such as Songs, Exercises or Reference."
            : "Your teacher hasn't uploaded any resources yet.",
        }
      : { title: "This folder is empty", text: null };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-col gap-4 lg:flex-row">
          <div className="flex-1">
            <SearchBox
              value={searchText}
              onChange={setSearchText}
              loading={search.loading}
            />
          </div>
          <div className="flex flex-col gap-4 sm:flex-row">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger aria-label="Category" className="w-full sm:w-48">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {Object.entries(categoryConfig).map(([value, { label }]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={instrument} onValueChange={setInstrument}>
              <SelectTrigger aria-label="Instrument" className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Instruments</SelectItem>
                <SelectItem value="GUITAR">Guitar</SelectItem>
                <SelectItem value="BASS">Bass</SelectItem>
                <SelectItem value="UKULELE">Ukulele</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <BreadcrumbNav
            trail={trail}
            onNavigate={navigate}
            dropTarget={libraryMove.dropTarget}
          />
          {isNavigating && (
            <LoadingSpinner size="sm" role="status" aria-label="Opening folder" />
          )}
        </div>
        {canManage && (
          <Button
            className="shrink-0"
            aria-haspopup="menu"
            aria-expanded={newMenu !== null}
            onClick={(event) => setNewMenu(positionBelow(event.currentTarget))}
          >
            <Plus />
            New
            <ChevronDown />
          </Button>
        )}
      </div>

      {canManage && trail.length > DEEP_FOLDER_LEVEL && (
        <p className="text-sm text-neutral-600">
          Consider flattening your structure for easier navigation.
        </p>
      )}

      {isSearching ? (
        <SearchResults
          query={query}
          results={search.results?.filter(matchesFilters) ?? null}
          failed={search.failed}
          onPreview={setPreviewFile}
          onDownload={download}
          onNavigate={navigate}
        />
      ) : subfolders.length === 0 && visibleFiles.length === 0 ? (
        <Card className="p-8 text-center">
          <FolderOpen
            aria-hidden
            className="mx-auto mb-4 h-12 w-12 text-neutral-400"
          />
          <h2
            {...contentsHeadingProps}
            className="mb-2 text-lg font-semibold outline-none"
          >
            {emptyState.title}
          </h2>
          {emptyState.text && (
            <p className="text-muted-foreground">{emptyState.text}</p>
          )}
          {canManage && !isFiltered && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button onClick={createFolder}>
                <FolderPlus />
                {isLibraryEmpty ? "Create First Folder" : "New Folder"}
              </Button>
              <Button variant="outline" onClick={() => router.push(uploadUrl)}>
                <Upload />
                Upload File
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <LibraryList
          key={currentFolderId ?? "root"}
          folders={subfolders}
          files={visibleFiles}
          canManage={canManage}
          libraryMove={libraryMove}
          onMove={setToMove}
          onOpenFolder={navigate}
          onRenameFolder={openNameModal}
          onPreview={setPreviewFile}
          onDownload={download}
        />
      )}

      {newMenu && (
        <ActionMenu
          label="New"
          position={newMenu}
          onClose={() => setNewMenu(null)}
          items={[
            { label: "New Folder", icon: <FolderPlus />, onSelect: createFolder },
            {
              label: "Upload File",
              icon: <Upload />,
              onSelect: () => router.push(uploadUrl),
            },
            {
              label: "Upload Folder",
              icon: <FolderUp />,
              onSelect: () =>
                router.push(folderUrl("/library/bulk-upload", currentFolderId)),
            },
            {
              label: "Bulk Upload",
              icon: <Files />,
              onSelect: () =>
                router.push(folderUrl("/library/bulk-upload", currentFolderId)),
            },
          ]}
        />
      )}

      {nameModal && (
        <FolderNameModal
          key={nameModal.key}
          folder={nameModal.folder}
          parent={trail.at(-1) ?? null}
          onClose={() =>
            setNameModal((current) =>
              current?.key === nameModal.key ? null : current,
            )
          }
        />
      )}

      {toMove && (
        <FolderMoveModal
          items={toMove}
          folders={folders}
          currentFolderId={currentFolderId}
          libraryMove={libraryMove}
          onClose={() => setToMove(null)}
        />
      )}

      <FilePreviewModal
        isOpen={!!previewFile}
        onClose={() => setPreviewFile(null)}
        file={previewFile}
        onDownload={() => previewFile && download(previewFile)}
      />
    </div>
  );
}
