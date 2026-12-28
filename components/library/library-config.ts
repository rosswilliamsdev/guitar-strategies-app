import { BookOpen, FileText, Music, Target } from "lucide-react";
import type { LibraryCategory } from "@prisma/client";

export const categoryConfig = {
  TABLATURE: { label: "Tablature", icon: FileText },
  SHEET_MUSIC: { label: "Sheet Music", icon: Music },
  CHORD_CHARTS: { label: "Chord Charts", icon: Target },
  SCALES: { label: "Scales", icon: Music },
  ETUDES: { label: "Etudes", icon: BookOpen },
  EXERCISES: { label: "Exercises", icon: Target },
  THEORY: { label: "Music Theory", icon: BookOpen },
  OTHER: { label: "Other", icon: FileText },
} satisfies Record<
  LibraryCategory,
  { label: string; icon: typeof FileText }
>;

export const fileExtension = (fileName: string) =>
  fileName.split(".").pop()?.toUpperCase() || "Unknown";

export const instrumentLabel = (instrument: string | null) =>
  instrument
    ? instrument.charAt(0) + instrument.slice(1).toLowerCase()
    : "Not specified";

export const count = (total: number, noun: string) =>
  `${total} ${noun}${total === 1 ? "" : "s"}`;

/** Opens a file in a new tab through a signed link. Throws if it can't. */
export async function downloadLibraryFile(fileId: string) {
  const response = await fetch(`/api/library/${fileId}/download`, {
    method: "POST",
  });
  const data = await response.json();
  if (!response.ok || !data.signedUrl) {
    throw new Error("Failed to get download URL");
  }

  const link = document.createElement("a");
  link.href = data.signedUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** A library page's address, opened at a folder. Null means the top level. */
export const folderUrl = (page: string, folderId: string | null) =>
  folderId ? `${page}?folder=${encodeURIComponent(folderId)}` : page;

const CONTENTS_ID = "library-contents";
/** For the heading above a folder's contents */
export const contentsHeadingProps = { id: CONTENTS_ID, tabIndex: -1 };

/** Moves focus to the contents when the element that had it is gone. */
export function recoverFocus() {
  if (document.activeElement === document.body) {
    document.getElementById(CONTENTS_ID)?.focus({ preventScroll: true });
  }
}
