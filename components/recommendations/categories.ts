import {
  BookOpen,
  GraduationCap,
  Monitor,
  Package,
  Smartphone,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { RecommendationCategory } from "@prisma/client";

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
