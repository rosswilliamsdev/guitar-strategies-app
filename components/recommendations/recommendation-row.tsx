"use client";

import { useState, type ReactNode } from "react";
import {
  BookOpen,
  ExternalLink,
  GraduationCap,
  Monitor,
  Package,
  Smartphone,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { RecommendationCategory } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { cn, isHttpUrl } from "@/lib/utils";

export interface RecommendationItem {
  id: string;
  title: string;
  description: string;
  link?: string;
  category: RecommendationCategory;
  price?: string;
  priority: number;
  createdAt: string;
}

export const CATEGORIES: Record<
  RecommendationCategory,
  { label: string; icon: LucideIcon }
> = {
  GEAR: { label: "Gear & Equipment", icon: Package },
  BOOKS: { label: "Books & Method Books", icon: BookOpen },
  SOFTWARE: { label: "Software & Tools", icon: Monitor },
  ONLINE_COURSES: { label: "Online Courses", icon: GraduationCap },
  APPS: { label: "Mobile Apps", icon: Smartphone },
  OTHER: { label: "Other Resources", icon: Tag },
};

/** About three lines on a phone. Longer descriptions can be opened. */
const LONG_DESCRIPTION = 140;

interface RecommendationRowProps {
  item: RecommendationItem;
  /** Buttons for the teacher who owns it */
  actions?: ReactNode;
}

/** Laid out like a shop's search result: picture, details, then price. */
export function RecommendationRow({ item, actions }: RecommendationRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { label, icon: Icon } = CATEGORIES[item.category];
  const url = item.link && isHttpUrl(item.link) ? item.link : null;
  const isLong = item.description.length > LONG_DESCRIPTION;

  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 sm:grid-cols-[7rem_minmax(0,1fr)_10rem] sm:gap-x-6 sm:p-6">
      <div className="flex aspect-square items-center justify-center self-start rounded-lg bg-neutral-100 text-neutral-500">
        <Icon
          className="h-7 w-7 sm:h-10 sm:w-10"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0">
        <h3 className="break-words text-base font-semibold text-foreground">
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              {item.title}
            </a>
          ) : (
            item.title
          )}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <PriorityBadge priority={item.priority} size="sm" />
          <span>{label}</span>
          <span className="hidden sm:inline">Added {item.createdAt}</span>
        </div>
        <p
          className={cn(
            "mt-2 whitespace-pre-line break-words text-sm text-foreground",
            isLong && !isExpanded && "line-clamp-2",
          )}
        >
          {item.description}
        </p>
        {isLong && (
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-expanded={isExpanded}
            className="-mb-2 min-h-11 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline md:mb-0 md:min-h-8"
          >
            {isExpanded ? "Show less" : "Show more"}
          </button>
        )}
      </div>

      <div className="col-start-2 flex min-w-0 flex-col gap-2 sm:col-start-3 sm:items-end">
        <div className="flex items-start justify-between gap-4 sm:flex-col sm:items-end sm:gap-2">
          {item.price && (
            <p className="min-w-0 break-words pt-2 text-lg font-semibold tabular-nums sm:pt-0 sm:text-right">
              {item.price}
            </p>
          )}
          {url && (
            <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
              <Button
                asChild
                size="sm"
                variant={actions ? "outline" : "primary"}
              >
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${item.title} (opens in a new tab)`}
                >
                  View
                  <ExternalLink />
                </a>
              </Button>
              <span className="max-w-32 truncate sm:max-w-40 text-xs text-muted-foreground">
                {new URL(url).hostname.replace(/^www\./, "")}
              </span>
            </div>
          )}
        </div>
        {actions && <div className="ml-auto flex">{actions}</div>}
      </div>
    </li>
  );
}
