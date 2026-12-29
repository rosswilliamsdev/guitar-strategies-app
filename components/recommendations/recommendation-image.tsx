"use client";

import { useState } from "react";
import type { RecommendationCategory } from "@prisma/client";
import { cn } from "@/lib/utils";
import { CATEGORIES } from "./categories";

interface RecommendationImageProps {
  src?: string;
  category?: RecommendationCategory;
  className?: string;
}

/**
 * The teacher's picture, or the category's icon if there isn't one or it
 * doesn't load. Decorative, because the title is always next to it.
 */
export function RecommendationImage({
  src,
  category = "OTHER",
  className,
}: RecommendationImageProps) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const { icon: Icon } = CATEGORIES[category];

  if (src && src !== failedSrc) {
    return (
      // next/image can't load it: the address needs the signed-in user's cookie
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        // Also catches a picture that failed before the page was interactive
        ref={(image) => {
          if (image?.complete && image.naturalWidth === 0) setFailedSrc(src);
        }}
        onError={() => setFailedSrc(src)}
        className={cn(
          "aspect-square w-full rounded-lg border bg-white object-contain",
          className,
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex aspect-square w-full items-center justify-center rounded-lg bg-neutral-100 text-neutral-500",
        className,
      )}
    >
      <Icon className="h-2/5 w-2/5" strokeWidth={1.5} aria-hidden="true" />
    </div>
  );
}
