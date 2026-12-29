"use client";

import { useEffect, useRef, useState } from "react";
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
import { AlertCircle, ImagePlus } from "lucide-react";
import type { RecommendationCategory } from "@prisma/client";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { shrinkImage } from "@/lib/shrink-image";
import { isHttpUrl } from "@/lib/utils";
import { CATEGORIES } from "./categories";
import { RecommendationImage } from "./recommendation-image";

interface RecommendationFormProps {
  teacherId: string;
  recommendation?: {
    id: string;
    title: string;
    description: string;
    link?: string;
    category: RecommendationCategory;
    price?: string;
    priority: number;
    /** The address of the current picture */
    image?: string;
  };
}

const priorities = [
  { value: "5", label: "Essential (Must Have)" },
  { value: "4", label: "High Priority (Strongly Recommended)" },
  { value: "3", label: "Recommended (Good to Have)" },
  { value: "2", label: "Optional (Nice to Have)" },
  { value: "1", label: "Consider Later (Future Purchase)" },
];

export function RecommendationForm({
  teacherId,
  recommendation,
}: RecommendationFormProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>("");

  // Form state
  const [title, setTitle] = useState(recommendation?.title || "");
  const [description, setDescription] = useState(
    recommendation?.description || ""
  );
  const [link, setLink] = useState(recommendation?.link || "");
  const [category, setCategory] = useState<RecommendationCategory | "">(
    recommendation?.category || ""
  );
  const [price, setPrice] = useState(recommendation?.price || "");
  const [priority, setPriority] = useState(
    recommendation?.priority.toString() || "3"
  );

  // Set once saved, so trying again after a failed picture doesn't add a copy
  const [savedId, setSavedId] = useState(recommendation?.id);
  const fileInput = useRef<HTMLInputElement>(null);
  const [newImage, setNewImage] = useState<{ file: File; preview: string }>();
  const [removeImage, setRemoveImage] = useState(false);
  const image =
    newImage?.preview ?? (removeImage ? undefined : recommendation?.image);

  useEffect(
    () => () => {
      if (newImage) URL.revokeObjectURL(newImage.preview);
    },
    [newImage]
  );

  const chooseImage = async (file: File) => {
    try {
      const small = await shrinkImage(file);
      setNewImage({ file: small, preview: URL.createObjectURL(small) });
      setError("");
    } catch {
      setError("That picture can't be opened. Try a JPG or PNG.");
    }
  };

  const saveImage = async (id: string) => {
    const body = new FormData();
    if (newImage) body.append("file", newImage.file);
    else if (!removeImage || !recommendation?.image) return;

    const response = await fetch(`/api/recommendations/${id}/image`, {
      method: newImage ? "PUT" : "DELETE",
      body: newImage ? body : undefined,
    }).catch(() => null);
    if (response?.ok) return;

    const reason = await response?.json().catch(() => null);
    throw new Error(
      `Everything except the picture was saved. ${reason?.error ?? "Check your connection."} You can try again, or cancel to leave the picture as it was.`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title || !description || !category) {
      setError("Please fill in all required fields");
      return;
    }

    if (link && !isHttpUrl(link)) {
      setError("Link must start with http:// or https://");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const url = savedId
        ? `/api/recommendations/${savedId}`
        : "/api/recommendations";

      const method = savedId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          description,
          link: link || null,
          category,
          price: price || null,
          priority: parseInt(priority),
          teacherId,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save recommendation");
      }

      const { recommendation: saved } = await response.json();
      setSavedId(saved.id);
      await saveImage(saved.id);

      // Success - redirect to recommendations page
      router.push("/recommendations");
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="p-4 sm:p-8 max-w-4xl mx-auto">
      <form onSubmit={handleSubmit} className="space-y-8">
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2">
            <AlertCircle className="h-5 w-5 text-red-500" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        {/* Title */}
        <div>
          <Label htmlFor="title">Title *</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Fender Stratocaster"
            className="mt-2"
            required
          />
        </div>

        {/* Description */}
        <div className="space-y-3">
          <div>
            <Label htmlFor="description">Description *</Label>
            <p className="text-xs text-muted-foreground mt-1 mb-3">
              Provide details about this recommendation and why you suggest it
            </p>
          </div>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why do you recommend this? Key features, benefits, and what makes it special for students..."
            rows={5}
            className="w-full"
            required
          />
        </div>

        {/* Picture */}
        <div>
          <Label htmlFor="image">Picture (Optional)</Label>
          <div className="mt-2 flex items-center gap-4">
            <RecommendationImage
              src={image}
              category={category || undefined}
              className="w-24 shrink-0"
            />
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInput}
                id="image"
                type="file"
                accept="image/*"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  // Lets the same file be chosen again after removing it
                  e.target.value = "";
                  if (file) void chooseImage(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInput.current?.click()}
              >
                <ImagePlus />
                {image ? "Change Picture" : "Choose Picture"}
              </Button>
              {image && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setNewImage(undefined);
                    setRemoveImage(true);
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Without one, students see an icon for the category
          </p>
        </div>

        {/* Link */}
        <div>
          <Label htmlFor="link">Link (Optional)</Label>
          <Input
            id="link"
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://example.com/product"
            className="mt-2"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Add a link to where students can view or purchase this item
          </p>
        </div>

        {/* Category and Priority */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>Category *</Label>
            <Select
              value={category}
              onValueChange={(value) =>
                setCategory(value as RecommendationCategory)
              }
              required
            >
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CATEGORIES).map(([value, { label }]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Priority *</Label>
            <Select value={priority} onValueChange={setPriority} required>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Select priority" />
              </SelectTrigger>
              <SelectContent>
                {priorities.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    <div className="flex items-center space-x-2">
                      <PriorityBadge priority={parseInt(p.value)} size="sm" />
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Price */}
        <div>
          <Label htmlFor="price">Price Range (Optional)</Label>
          <Input
            id="price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="e.g. Free, $50-100, $299"
            className="mt-2"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Help students understand the expected cost
          </p>
        </div>

        {/* Submit */}
        <div className="flex flex-wrap gap-4">
          <Button type="submit" disabled={isLoading} className="flex-1">
            {isLoading
              ? recommendation
                ? "Updating..."
                : "Creating..."
              : recommendation
              ? "Update Recommendation"
              : "Create Recommendation"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.push("/recommendations")}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
