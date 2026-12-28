"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  Upload, 
  X, 
  FileText, 
  AlertCircle, 
  CheckCircle2,
  UploadCloud,
  FolderOpen,
  FolderUp
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { displayPath } from "@/lib/library-paths";
import type { LibraryFileView, LibraryFolderView } from "@/types";
import { FolderSelect } from "./folder-select";
import { count, folderUrl } from "./library-config";
import {
  isHiddenFile,
  MAX_FOLDER_FILES,
  placeKey,
  relativeFolder,
  uploadWithinLimit,
} from "@/lib/library-upload";

interface BulkUploadFile {
  id: string;
  file: File;
  title: string;
  description: string;
  category: string;
  instrument: string;
  status: 'pending' | 'uploading' | 'success' | 'error' | 'duplicate';
  error?: string;
  isDuplicate?: boolean;
  /** Where it was in an uploaded folder, e.g. "Songs/Blues" */
  folder?: string;
}

interface LibraryBulkUploadProps {
  teacherId: string;
  folders: LibraryFolderView[];
  /** The folder to start with. Null means the top level. */
  initialFolderId: string | null;
}

const categories = [
  { value: "TABLATURE", label: "Tablature" },
  { value: "SHEET_MUSIC", label: "Sheet Music" },
  { value: "CHORD_CHARTS", label: "Chord Charts" },
  { value: "SCALES", label: "Scales" },
  { value: "ETUDES", label: "Etudes" },
  { value: "EXERCISES", label: "Exercises" },
  { value: "THEORY", label: "Music Theory" },
  { value: "OTHER", label: "Other" },
];

const instruments = [
  { value: "GUITAR", label: "Guitar" },
  { value: "BASS", label: "Bass" },
  { value: "UKULELE", label: "Ukulele" },
];

const allowedFileTypes = [
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".midi",
  ".mid",
  // Guitar tablature formats
  ".gp",
  ".gp3",
  ".gp4",
  ".gp5",
  ".gp6",
  ".gp7",
  ".gpx",
  ".ptb",
  ".ptx",
  ".tg",
];

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function LibraryBulkUpload({
  teacherId,
  folders,
  initialFolderId,
}: LibraryBulkUploadProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [folderId, setFolderId] = useState(initialFolderId);
  const [isUploading, setIsUploading] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [globalError, setGlobalError] = useState<string>("");
  const [files, setFiles] = useState<BulkUploadFile[]>([]);
  
  // Bulk settings that apply to all files
  const [bulkCategory, setBulkCategory] = useState("TABLATURE");
  const [bulkDescription, setBulkDescription] = useState("");
  const [bulkInstrument, setBulkInstrument] = useState("GUITAR");

  const newUpload = (file: File): BulkUploadFile => ({
    id: Math.random().toString(36).substr(2, 9),
    file,
    // Filename without extension as default title
    title: file.name.split(".").slice(0, -1).join("."),
    description: bulkDescription,
    category: bulkCategory,
    instrument: bulkInstrument,
    status: 'pending',
  });

  /** A folder often holds other things too, so skip what can't be uploaded. */
  const handleFolderSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const visible = Array.from(e.target.files || []).filter(f => !isHiddenFile(f));
    // Lets the same folder be chosen again after a change
    e.target.value = "";

    const supported = visible.filter(f =>
      f.size <= MAX_FILE_BYTES &&
      allowedFileTypes.includes("." + f.name.split(".").pop()?.toLowerCase())
    );
    const listed = new Set(files.map(f => placeKey(f.folder ?? null, f.file.name)));
    const added = supported.filter(f => !listed.has(placeKey(relativeFolder(f), f.name)));

    if (supported.length === 0) {
      setGlobalError("That folder has no files that can be uploaded.");
      return;
    }
    if (files.length + added.length > MAX_FOLDER_FILES) {
      setGlobalError(`You can upload up to ${MAX_FOLDER_FILES} files at once. Choose a smaller folder.`);
      return;
    }

    setFiles(prev => [
      ...prev,
      ...added.map(f => ({ ...newUpload(f), folder: relativeFolder(f) })),
    ]);
    const skipped = visible.length - supported.length;
    setGlobalError(
      skipped > 0
        ? `${count(skipped, "file")} skipped: unsupported type or over 10MB.`
        : ""
    );
  };

  const handleFilesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = "";
    if (selectedFiles.length === 0) return;

    const newFiles: BulkUploadFile[] = [];
    let hasErrors = false;

    // Check for duplicates first
    const fileNamesParam = selectedFiles.map(f => f.name).join(',');
    let existingFiles: string[] = [];

    try {
      const response = await fetch(`/api/library/check-duplicate?fileNames=${encodeURIComponent(fileNamesParam)}&teacherId=${teacherId}`);
      const data = await response.json();
      existingFiles = data.existingFiles || [];
    } catch (err) {
      console.error("Error checking for duplicates:", err);
      // Continue even if check fails
    }

    selectedFiles.forEach((file) => {
      // Validate file size (10MB limit)
      if (file.size > MAX_FILE_BYTES) {
        setGlobalError("One or more files exceed the 10MB size limit");
        hasErrors = true;
        return;
      }

      // Validate file type
      const fileExtension = "." + file.name.split(".").pop()?.toLowerCase();
      if (!allowedFileTypes.includes(fileExtension)) {
        setGlobalError(
          `File type not supported: ${file.name}. Allowed types: ${allowedFileTypes.join(", ")}`
        );
        hasErrors = true;
        return;
      }

      // Check if this file is a duplicate
      const isDuplicate = existingFiles.includes(file.name);

      newFiles.push({
        ...newUpload(file),
        status: isDuplicate ? 'duplicate' : 'pending',
        isDuplicate,
        error: isDuplicate ? 'File already exists in library' : undefined
      });
    });

    if (!hasErrors) {
      setFiles(prev => [...prev, ...newFiles]);
      setGlobalError("");

      // Show warning if duplicates found
      const duplicateCount = newFiles.filter(f => f.isDuplicate).length;
      if (duplicateCount > 0) {
        setGlobalError(`Warning: ${duplicateCount} duplicate file(s) detected. These will be skipped during upload.`);
      }
    }
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const updateFile = (id: string, updates: Partial<BulkUploadFile>) => {
    setFiles(prev => prev.map(f => f.id === id ? { ...f, ...updates } : f));
  };

  const applyBulkSettings = () => {
    setFiles(prev => prev.map(f => ({
      ...f,
      category: bulkCategory || f.category,
      description: bulkDescription || f.description,
      instrument: bulkInstrument || f.instrument
    })));
  };

  /**
   * Finds or creates the folders that uploaded folders need. Returns where each
   * file goes, and which files are already there.
   */
  const prepareFolders = async (uploads: BulkUploadFile[]) => {
    const folderIds = new Map<string, string>();
    const alreadyThere = new Set<string>();
    const paths = [...new Set(uploads.flatMap(f => f.folder ?? []))];
    if (paths.length === 0) return { folderIds, alreadyThere };

    const response = await fetch('/api/library/folders/ensure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentId: folderId, paths: paths.map(p => p.split('/')) }),
    });
    const created = await response.json();
    if (!response.ok) throw new Error(created.error);
    paths.forEach((path, i) => folderIds.set(path, created.data.ids[i]));

    const libraryResponse = await fetch('/api/library');
    const library = await libraryResponse.json();
    if (!libraryResponse.ok) throw new Error(library.error);
    const existing = new Set(
      library.data.files.map((f: LibraryFileView) => placeKey(f.folderId, f.fileName))
    );
    for (const { id, folder, file } of uploads) {
      const target = folder && folderIds.get(folder);
      if (target && existing.has(placeKey(target, file.name))) alreadyThere.add(id);
    }
    return { folderIds, alreadyThere };
  };

  const uploadSingleFile = async (
    fileData: BulkUploadFile,
    targetId: string | null
  ): Promise<{ ok: boolean; folderDeleted?: boolean; error?: string }> => {
    try {
      updateFile(fileData.id, { status: 'uploading' });

      const formData = new FormData();
      formData.append('file', fileData.file);
      formData.append('title', fileData.title);
      formData.append('description', fileData.description);
      formData.append('category', fileData.category);
      formData.append('instrument', fileData.instrument);
      formData.append('isPublic', 'true');
      if (targetId) formData.append('folderId', targetId);

      const response = await uploadWithinLimit(
        () => fetch('/api/library/upload', { method: 'POST', body: formData }),
        () => setIsWaiting(true)
      ).finally(() => setIsWaiting(false));

      const result = await response.json();

      if (response.ok) {
        updateFile(fileData.id, { status: 'success' });
        return { ok: true, folderDeleted: result.folderDeleted };
      } else {
        updateFile(fileData.id, { 
          status: 'error', 
          error: result.error || 'Upload failed' 
        });
        return { ok: false, error: result.error };
      }
    } catch {
      updateFile(fileData.id, {
        status: 'error',
        error: 'Network error or server unavailable'
      });
      return { ok: false };
    }
  };

  const handleBulkUpload = async () => {
    if (files.length === 0) {
      setGlobalError("Please select files to upload");
      return;
    }

    // Skip duplicates, and files that an earlier try already uploaded. Files from
    // a folder are checked again below, because their destination can change.
    const candidates = files.filter(
      f => (f.folder || !f.isDuplicate) && f.status !== 'success'
    );

    if (candidates.length === 0) {
      setGlobalError("All selected files are duplicates or already uploaded.");
      return;
    }

    // Validate that all files have required fields
    const invalidFiles = candidates.filter(f => !f.category);
    if (invalidFiles.length > 0) {
      setGlobalError("All files must have a category selected");
      return;
    }

    setIsUploading(true);
    setGlobalError("");

    let prepared: Awaited<ReturnType<typeof prepareFolders>>;
    try {
      prepared = await prepareFolders(candidates);
    } catch (error) {
      setGlobalError(
        (error instanceof Error && error.message) || "Couldn't create the folders. Please try again."
      );
      setIsUploading(false);
      return;
    }
    const { folderIds, alreadyThere } = prepared;
    setFiles(prev => prev.map(f => {
      if (!f.folder || f.status === 'success') return f;
      return alreadyThere.has(f.id)
        ? { ...f, isDuplicate: true, status: 'duplicate', error: 'File already exists in this folder' }
        : { ...f, isDuplicate: false, status: 'pending', error: undefined };
    }));
    const filesToUpload = candidates.filter(f => !alreadyThere.has(f.id));
    const duplicateCount =
      files.filter(f => !f.folder && f.isDuplicate).length + alreadyThere.size;

    if (filesToUpload.length === 0) {
      setIsUploading(false);
      setGlobalError("These files are already in your library.");
      return;
    }

    // Upload files concurrently (max 3 at a time to avoid overwhelming the server)
    const batchSize = 3;
    const batches: BulkUploadFile[][] = [];

    for (let i = 0; i < filesToUpload.length; i += batchSize) {
      batches.push(filesToUpload.slice(i, i + batchSize));
    }

    let successCount = 0;
    let folderDeleted = false;

    for (const batch of batches) {
      const promises = batch.map(f =>
        uploadSingleFile(f, f.folder ? folderIds.get(f.folder)! : folderId)
      );
      const results = await Promise.all(promises);
      successCount += results.filter(({ ok }) => ok).length;
      folderDeleted ||= results.some(
        (result) => result.folderDeleted || result.error === 'Folder not found'
      );
    }

    setIsUploading(false);

    const totalAttempted = filesToUpload.length;
    const skippedMessage = duplicateCount > 0 ? ` (${duplicateCount} duplicate(s) skipped)` : '';

    if (successCount === totalAttempted) {
      // All uploads successful
      const folder = folders.find(({ id }) => id === folderId);
      const uploaded = `${successCount} ${successCount === 1 ? 'file' : 'files'} uploaded`;
      if (folderDeleted) {
        toast.error(uploaded, 'Destination folder was deleted. Look for them in the Library root.');
      } else {
        toast.success(`${uploaded} to ${displayPath(folder?.path)}${skippedMessage}`);
      }
      router.push(folderUrl("/library", folderDeleted ? null : folderId));
    } else {
      setGlobalError(`${successCount}/${totalAttempted} files uploaded successfully${skippedMessage}. ${
        folderDeleted
          ? 'The destination folder was deleted, so uploaded files are in the Library root. Choose another folder for the rest.'
          : 'Check individual file errors below.'
      }`);
    }
  };

  const getStatusIcon = (status: BulkUploadFile['status']) => {
    switch (status) {
      case 'pending': return <FileText className="h-4 w-4 text-muted-foreground" />;
      case 'uploading': return <UploadCloud className="h-4 w-4 text-blue-500 animate-pulse" />;
      case 'success': return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'error': return <AlertCircle className="h-4 w-4 text-red-500" />;
      case 'duplicate': return <AlertCircle className="h-4 w-4 text-yellow-500" />;
      default: return <FileText className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-6">
      {globalError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{globalError}</span>
        </div>
      )}

      <Card className="p-6">
        <FolderSelect
          folders={folders}
          value={folderId}
          onChange={setFolderId}
          disabled={isUploading}
        />
      </Card>

      {/* File Selection */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-foreground mb-4">Select Files</h2>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
          <label
            htmlFor="bulk-files"
            className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring transition-colors"
          >
            <div className="flex flex-col items-center justify-center">
              <FolderOpen className="w-8 h-8 mb-2 text-muted-foreground" />
              <p className="text-sm text-foreground">
                <span className="font-semibold">Click to select multiple files</span>
              </p>
              <p className="text-xs text-muted-foreground">
                PDF, DOC, images, MIDI files (max 10MB each)
              </p>
            </div>
            <input
              id="bulk-files"
              type="file"
              multiple
              className="sr-only"
              onChange={handleFilesSelect}
              disabled={isUploading}
              accept={allowedFileTypes.join(",")}
            />
          </label>
          <label
            htmlFor="bulk-folder"
            className="flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border p-2 text-center transition-colors hover:border-primary/50 hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring"
          >
            <FolderUp className="mb-2 h-8 w-8 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">Click to select a folder</span>
            <span className="text-xs text-muted-foreground">
              Its subfolders are created in your library
            </span>
            <input
              id="bulk-folder"
              type="file"
              className="sr-only"
              onChange={handleFolderSelect}
              disabled={isUploading}
              {...{ webkitdirectory: "" }}
            />
          </label>
          </div>
          
          <p className="text-sm text-muted-foreground">
            Selected: {files.length} files
          </p>
        </div>
      </Card>

      {/* Bulk Settings */}
      {files.length > 0 && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">
            Apply Settings to All Files
          </h2>
          <div className="mb-4">
            <Label>Default Instrument *</Label>
            <Select value={bulkInstrument} onValueChange={setBulkInstrument}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select instrument" />
              </SelectTrigger>
              <SelectContent>
                {instruments.map(inst => (
                  <SelectItem key={inst.value} value={inst.value}>
                    {inst.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mb-4">
            <Label>Default Category</Label>
            <Select value={bulkCategory} onValueChange={setBulkCategory}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select category (optional)" />
              </SelectTrigger>
              <SelectContent>
                {categories.map(cat => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mb-4">
            <Label>Default Description</Label>
            <Textarea
              value={bulkDescription}
              onChange={(e) => setBulkDescription(e.target.value)}
              placeholder="Description to apply to all files"
              className="mt-2"
              rows={2}
            />
          </div>

          <Button onClick={applyBulkSettings} variant="secondary">
            Apply to All Files
          </Button>
        </Card>
      )}

      {/* File List */}
      {files.length > 0 && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">
            Files to Upload ({files.length})
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {files.map((fileData) => (
              <div key={fileData.id} className="border rounded-lg p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center space-x-2">
                    {getStatusIcon(fileData.status)}
                    <div>
                      <p className="font-medium text-sm break-all">{fileData.file.name}</p>
                      {fileData.folder && (
                        <p className="text-xs text-muted-foreground break-all">{fileData.folder}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {(fileData.file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => removeFile(fileData.id)}
                    disabled={fileData.status === 'uploading'}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                
                {(fileData.status === 'error' || fileData.status === 'duplicate') && fileData.error && (
                  <div className="mb-3 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
                    {fileData.status === 'error' && 'Error: '}{fileData.error}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Title</Label>
                    <Input
                      value={fileData.title}
                      onChange={(e) => updateFile(fileData.id, { title: e.target.value })}
                      placeholder="File title"
                      className="mt-1"
                      disabled={fileData.status === 'uploading'}
                    />
                  </div>
                  
                  <div>
                    <Label className="text-xs">Category</Label>
                    <Select 
                      value={fileData.category} 
                      onValueChange={(value) => updateFile(fileData.id, { category: value })}
                      disabled={fileData.status === 'uploading'}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => (
                          <SelectItem key={cat.value} value={cat.value}>
                            {cat.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            ))}
          </div>
          
          <div className="mt-6 flex items-center justify-between">
            <div role="status" className="text-sm text-muted-foreground">
              {isWaiting && 'Pausing for a moment to stay within the upload limit. '}
              {files.filter(f => f.status === 'success').length} uploaded, {files.filter(f => f.status === 'error').length} failed
            </div>
            <Button 
              onClick={handleBulkUpload}
              disabled={isUploading || files.length === 0}
              className="px-6"
            >
              {isUploading ? (
                <>
                  <UploadCloud className="h-4 w-4 mr-2 animate-pulse" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload {files.length} Files
                </>
              )}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}