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
import { Upload, X, FileText, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { LibraryFolderView } from "@/types";
import { FolderSelect } from "./folder-select";
import { folderUrl } from "./library-config";

interface LibraryUploadProps {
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

export function LibraryUpload({
  teacherId,
  folders,
  initialFolderId,
}: LibraryUploadProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [folderId, setFolderId] = useState(initialFolderId);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>("");

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("TABLATURE");
  const [instrument, setInstrument] = useState("GUITAR");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      setError("File size must be less than 10MB");
      return;
    }

    // Validate file type
    const fileExtension = "." + file.name.split(".").pop()?.toLowerCase();
    if (!allowedFileTypes.includes(fileExtension)) {
      setError(
        `File type not supported. Allowed types: ${allowedFileTypes.join(", ")}`
      );
      return;
    }

    // Check for duplicate file
    try {
      const response = await fetch(`/api/library/check-duplicate?fileName=${encodeURIComponent(file.name)}&teacherId=${teacherId}`);
      const data = await response.json();

      if (data.exists) {
        setIsDuplicate(true);
        setError(`A file named "${file.name}" already exists in your library. Please rename the file or remove the existing one first.`);
        return;
      }
    } catch (err) {
      console.error("Error checking for duplicates:", err);
      // Continue with upload even if duplicate check fails
    }

    setSelectedFile(file);
    setIsDuplicate(false);
    setError("");

    // Auto-fill title if empty (but user can clear it later)
    if (!title) {
      const fileName = file.name.split(".").slice(0, -1).join(".");
      setTitle(fileName);
    }
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile || !instrument) {
      setError("Please fill in all required fields and select a file");
      return;
    }

    if (isDuplicate) {
      setError("Cannot upload duplicate file. Please select a different file.");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      // Create form data
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("title", title);
      formData.append("description", description);
      formData.append("category", category);
      formData.append("instrument", instrument);
      formData.append("isPublic", "true");
      formData.append("teacherId", teacherId);
      if (folderId) formData.append("folderId", folderId);

      const response = await fetch("/api/library/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Upload failed");
      }

      const { folderDeleted } = await response.json();
      if (folderDeleted) {
        toast.error(
          "Destination folder was deleted",
          "File saved to Library root."
        );
      }

      // Success - redirect to the folder the file is in
      router.push(folderUrl("/library", folderDeleted ? null : folderId));
    } catch (error) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="p-8 max-w-2xl mx-auto">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2">
            <AlertCircle className="h-5 w-5 text-red-500" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        {/* File Upload */}
        <div>
          <Label htmlFor="file" className="text-base font-medium">
            File Upload *
          </Label>
          <div className="mt-2">
            {!selectedFile ? (
              <label
                htmlFor="file"
                className="flex flex-col items-center justify-center w-full h-64 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 hover:bg-muted/50 transition-colors"
              >
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <Upload className="w-10 h-10 mb-3 text-muted-foreground" />
                  <p className="mb-2 text-sm text-foreground">
                    <span className="font-semibold">Click to upload</span> or
                    drag and drop
                  </p>
                  <p className="text-xs text-muted-foreground">
                    PDF, DOC, images, MIDI, Guitar Pro, PowerTab, TuxGuitar (max 10MB)
                  </p>
                </div>
                <input
                  id="file"
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                  accept={allowedFileTypes.join(",")}
                />
              </label>
            ) : (
              <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
                <div className="flex items-center space-x-3">
                  <FileText className="h-8 w-8 text-muted-foreground" />
                  <div>
                    <p className="font-medium">{selectedFile.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedFile(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>

        <FolderSelect
          folders={folders}
          value={folderId}
          onChange={setFolderId}
          disabled={isLoading}
        />

        {/* Title */}
        <div>
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={selectedFile ? `Default: ${selectedFile.name.split('.').slice(0, -1).join('.')}` : "Title (optional - will use filename if empty)"}
            className="mt-2"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Leave blank to use the filename as the title
          </p>
        </div>

        {/* Description */}
        <div>
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the content"
            rows={4}
            className="mt-2"
          />
        </div>

        {/* Instrument and Category */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Instrument *</Label>
            <Select value={instrument} onValueChange={setInstrument} required>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select instrument" />
              </SelectTrigger>
              <SelectContent>
                {instruments.map((inst) => (
                  <SelectItem key={inst.value} value={inst.value}>
                    {inst.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select category (optional)" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Submit */}
        <div className="flex flex-wrap gap-4">
          <Button
            type="submit"
            disabled={isLoading || !selectedFile}
            className="flex-1"
          >
            {isLoading ? "Uploading..." : "Upload Resource"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.push(folderUrl("/library", initialFolderId))}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
