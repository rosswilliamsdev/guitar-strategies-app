/**
 * @fileoverview Zod validation schemas for form and API validation.
 *
 * This file contains comprehensive validation schemas using Zod for:
 * - Authentication and registration forms
 * - User profile updates
 * - Lesson creation and management
 * - Library item management
 * - Recommendations system
 * - Invoice and billing
 * - Scheduling and availability
 * - Curriculum and progress tracking
 * - File uploads and API responses
 *
 * All schemas include appropriate error messages and data transformation
 * where needed. Validation functions are exported for common use cases.
 */

import { z } from "zod";
import {
  Role,
  LessonStatus,
  LinkType,
  RecommendationCategory,
  InvoiceStatus,
  LibraryCategory,
  CurriculumCategory,
  ProgressStatus,
  SlotStatus,
  SubscriptionStatus,
  BillingStatus,
} from "@prisma/client";
import { isHttpUrl } from "@/lib/utils";

// ========================================
// Authentication Schemas
// ========================================

/**
 * Schema for user login form validation.
 * Validates email format and ensures password is provided.
 */
export const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

/**
 * Schema for user registration form validation.
 * Includes role-specific fields and password confirmation validation.
 * Supports teacher-specific fields (bio, hourly rate) and student-specific fields.
 */
export const registerSchema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Please enter a valid email address"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/,
        "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character (@$!%*?&)"
      ),
    confirmPassword: z.string(),
    role: z.nativeEnum(Role),
    // Teacher-specific fields
    bio: z.string().optional(),
    hourlyRate: z.number().min(10).max(500).optional(),
    timezone: z.string().default("America/Chicago"),
    // Student-specific fields
    teacherId: z.string().optional(),
    goals: z.string().optional(),
    phoneNumber: z.string().optional(),
    parentEmail: z.string().email().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/,
        "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character (@$!%*?&)"
      ),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords don't match",
    path: ["confirmPassword"],
  });

/**
 * Schema for forgot password request.
 * Validates email format for password reset request.
 */
export const forgotPasswordSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

/**
 * Schema for accepting student invitation.
 * Validates invitation token and new password.
 */
export const acceptInvitationSchema = z.object({
  token: z.string().min(32, "Invalid invitation token"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      "Password must contain at least one uppercase letter, one lowercase letter, and one number"
    ),
});

/**
 * Schema for password reset form validation.
 * Validates token and new password with confirmation.
 */
export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/,
      "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character (@$!%*?&)"
    ),
});

// ========================================
// Profile Schemas
// ========================================
// Define timezoneSchema early as it's used by other schemas
export const timezoneSchema = z.string().refine(
  (tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: "Invalid timezone" }
);

export const teacherProfileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  bio: z
    .string()
    .max(500, "Bio must be less than 500 characters")
    .optional()
    .nullable(),
  timezone: timezoneSchema,
  phoneNumber: z.string().optional().nullable(),
  // Payment method fields for invoice generation - allow empty strings and convert to null
  venmoHandle: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (val === "" ? null : val)),
  paypalEmail: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (val === "" ? null : val))
    .refine(
      (val) => !val || val.includes("@"),
      "Please enter a valid PayPal email"
    ),
  zelleEmail: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (val === "" ? null : val)),
});

export const studentProfileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  goals: z
    .string()
    .max(500, "Goals must be less than 500 characters")
    .optional(),
  phoneNumber: z.string().optional(),
  parentEmail: z
    .string()
    .email("Please enter a valid email address")
    .optional(),
});

// ========================================
// Lesson Schemas
// ========================================
export const createLessonSchema = z.object({
  studentId: z.string().min(1, "Student is required"),
  date: z
    .string()
    .datetime()
    .or(z.date())
    .transform((val) => new Date(val)),
  duration: z
    .number()
    .min(15, "Lesson must be at least 15 minutes")
    .max(180, "Lesson cannot exceed 3 hours")
    .default(30),
  notes: z
    .string()
    .max(5000, "Notes must be less than 5000 characters")
    .optional(),
  homework: z
    .string()
    .max(500, "Homework must be less than 500 characters")
    .optional(),
  progress: z
    .string()
    .max(500, "Progress notes must be less than 500 characters")
    .optional(),
  focusAreas: z.array(z.string()).optional(),
  songsPracticed: z.array(z.string()).optional(),
  nextSteps: z
    .string()
    .max(300, "Next steps must be less than 300 characters")
    .optional(),
  status: z.nativeEnum(LessonStatus).default("COMPLETED"),
  studentRating: z.number().min(1).max(5).optional(),
  teacherRating: z.number().min(1).max(5).optional(),
  // The same for every attempt to save one lesson, so a retry can't duplicate it
  requestKey: z.string().uuid().optional(),
});

export const updateLessonSchema = createLessonSchema.partial().extend({
  id: z.string().min(1, "Lesson ID is required"),
});

export const lessonFiltersSchema = z.object({
  studentId: z.string().optional(),
  teacherId: z.string().optional(),
  status: z.nativeEnum(LessonStatus).optional(),
  dateFrom: z.date().optional(),
  dateTo: z.date().optional(),
  duration: z
    .object({
      min: z.number().optional(),
      max: z.number().optional(),
    })
    .optional(),
});

// ========================================
// Library Schemas
// ========================================
export const createLibraryItemSchema = z.object({
  title: z
    .string()
    .min(1, "Title is required")
    .max(100, "Title must be less than 100 characters"),
  description: z
    .string()
    .max(500, "Description must be less than 500 characters")
    .optional(),
  category: z.nativeEnum(LibraryCategory),
  tags: z.array(z.string()).optional(),
  isPublic: z.boolean().default(false),
});

export const updateLibraryItemSchema = createLibraryItemSchema
  .partial()
  .extend({
    id: z.string().min(1, "Library item ID is required"),
  });

export const libraryFiltersSchema = z.object({
  category: z.nativeEnum(LibraryCategory).optional(),
  isPublic: z.boolean().optional(),
  teacherId: z.string().optional(),
  tags: z.array(z.string()).optional(),
  search: z.string().optional(),
});

const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Folder name is required")
  .max(100, "Folder name must be 100 characters or less")
  .refine((name) => !name.includes("/"), 'Folder name can\'t contain "/"')
  .refine((name) => !/\p{Cc}/u.test(name), "Folder name has invalid characters")
  .transform((name) => name.normalize("NFC"));

export const createFolderSchema = z.object({
  name: folderNameSchema,
  parentId: z.string().min(1).nullish(),
});

export const ensureFoldersSchema = z.object({
  parentId: z.string().min(1).nullish(),
  paths: z.array(z.array(folderNameSchema).min(1).max(100)).min(1).max(500),
});

export const renameFolderSchema = z.object({ name: folderNameSchema });

export const deleteFoldersSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Choose a folder to delete").max(500),
});

export const moveLibraryItemsSchema = z
  .object({
    folderIds: z.array(z.string().min(1)).max(500).default([]),
    fileIds: z.array(z.string().min(1)).max(500).default([]),
    /** Null is the top level */
    targetId: z.string().min(1).nullable(),
  })
  .refine(
    ({ folderIds, fileIds }) => folderIds.length + fileIds.length > 0,
    "Choose something to move",
  );

export const librarySearchSchema = z
  .string()
  .trim()
  .min(2, "Type at least 2 characters to search")
  .max(100, "Search must be 100 characters or less")
  // Postgres rejects this character
  .refine((query) => !query.includes("\0"), "Search has invalid characters");

// ========================================
// Lesson Link Schemas
// ========================================
export const lessonLinksSchema = z.array(
  z.object({
    title: z.string("Each link needs a title").min(1, "Each link needs a title"),
    url: z.string("Each link needs a URL").refine(isHttpUrl, {
      // The teacher may be editing a lesson that already has a bad link
      error: ({ input }) =>
        `Links must start with http:// or https://. Remove "${input}" and save again.`,
    }),
    description: z.string().nullish(),
    linkType: z.enum(LinkType).default("WEBSITE"),
  }),
  "Links array is required",
);

// ========================================
// Recommendation Schemas
// ========================================
export const recommendationSchema = z.object({
  title: z
    .string("Title is required")
    .trim()
    .min(1, "Title is required")
    .max(100, "Title must be 100 characters or less"),
  description: z
    .string("Description is required")
    .trim()
    .min(1, "Description is required")
    .max(1000, "Description must be 1000 characters or less"),
  link: z
    .string()
    .refine(isHttpUrl, "Link must start with http:// or https://")
    .nullish(),
  category: z.enum(RecommendationCategory, "Please select a category"),
  price: z.string().max(50, "Price must be 50 characters or less").nullish(),
  priority: z
    .int("Priority must be a whole number")
    .min(1, "Priority must be between 1 and 5")
    .max(5, "Priority must be between 1 and 5"),
});

// ========================================
// Invoice Schemas
// ========================================
/** Creates an invoice or replaces its contents. The server works out the amounts. */
export const invoiceSchema = z
  .object({
    studentId: z.string().nullish(),
    /** For someone who isn't a student in the app */
    customFullName: z.string().trim().max(100, "That name is too long").nullish(),
    customEmail: z.email("Enter a valid email address").nullish(),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month"),
    dueDate: z.iso.datetime("Choose a due date"),
    items: z
      .array(
        z.object({
          description: z
            .string()
            .trim()
            .min(1, "Describe each item")
            .max(500, "That description is too long"),
          quantity: z
            .number()
            .int()
            .min(1, "Each quantity must be at least 1")
            .max(100, "That quantity is too large"),
          /** Cents */
          rate: z
            .number()
            .int()
            .min(0, "Rates can't be negative")
            .max(1_000_000, "That rate is too large"),
          lessonDate: z.iso.datetime().nullish(),
          lessonId: z.string().min(1).nullish(),
        }),
      )
      .min(1, "Add at least one item")
      .max(100, "That's too many items for one invoice"),
  })
  .refine((invoice) => invoice.studentId || (invoice.customFullName && invoice.customEmail), {
    message: "Choose a student, or enter a name and email",
  })
  .refine(
    ({ items }) =>
      items.reduce((sum, item) => sum + item.quantity * item.rate, 0) <= 100_000_000,
    { message: "That total is too large" },
  );

export const markInvoicePaidSchema = z.object({
  status: z.literal("PAID", "Invoices can only be marked as paid"),
  paymentMethod: z.string().trim().min(1, "Choose a payment method").max(50),
  paymentNotes: z.string().trim().max(500, "That note is too long").optional(),
});

export const billableLessonsSchema = z.object({
  studentId: z.string().min(1, "Choose a student"),
  from: z.iso.datetime("Choose a month"),
  to: z.iso.datetime("Choose a month"),
});

export const invoiceFiltersSchema = z.object({
  teacherId: z.string().optional(),
  studentId: z.string().optional(),
  status: z.nativeEnum(InvoiceStatus).optional(),
  month: z.string().optional(),
  dateRange: z
    .object({
      from: z.date().optional(),
      to: z.date().optional(),
    })
    .optional(),
});

// ========================================
// File Upload Schemas
// ========================================
export const fileUploadSchema = z.object({
  fileName: z.string().min(1, "File name is required"),
  fileSize: z
    .number()
    .max(10 * 1024 * 1024, "File size must be less than 10MB"),
  fileType: z
    .string()
    .refine(
      (type) =>
        ["application/pdf", "image/jpeg", "image/png", "image/gif"].includes(
          type
        ),
      "Only PDF, JPEG, PNG, and GIF files are allowed"
    ),
});

// ========================================
// Search & Pagination Schemas
// ========================================
export const paginationSchema = z.object({
  page: z.number().min(1).default(1),
  limit: z.number().min(1).max(100).default(10),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const searchSchema = z.object({
  query: z.string().min(1, "Search query is required"),
  filters: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
});

// ========================================
// Teacher Scheduling Schemas
// ========================================
export const availabilitySchema = z.object({
  dayOfWeek: z.number().min(0).max(6), // 0-6 (Sunday-Saturday)
  startTime: z
    .string()
    .regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  endTime: z
    .string()
    .regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  isActive: z.boolean().default(true),
});

export const weeklyAvailabilitySchema = z.array(availabilitySchema).refine(
  (slots) => {
    // Check for overlapping slots on the same day
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        if (slots[i].dayOfWeek === slots[j].dayOfWeek) {
          const start1 = timeToMinutes(slots[i].startTime);
          const end1 = timeToMinutes(slots[i].endTime);
          const start2 = timeToMinutes(slots[j].startTime);
          const end2 = timeToMinutes(slots[j].endTime);

          if (start1 < end2 && end1 > start2) {
            return false;
          }
        }
      }
    }
    return true;
  },
  { message: "Availability slots cannot overlap on the same day" }
);

export const lessonSettingsSchema = z
  .object({
    allows30Min: z.boolean(),
    allows60Min: z.boolean(),
    price30Min: z.number().min(0),
    price60Min: z.number().min(0),
    advanceBookingDays: z.number().min(1).max(90),
  })
  .refine((data) => data.allows30Min || data.allows60Min, {
    message: "At least one lesson duration must be enabled",
  });

export const bookingSchema = z.object({
  teacherId: z.string().min(1, "Teacher is required"),
  date: z
    .union([z.string().datetime(), z.string()])
    .transform((val) => new Date(val)),
  duration: z.literal(30).or(z.literal(60)),
  timezone: z.string(),
  isRecurring: z.boolean().default(false),
  recurringWeeks: z.number().min(2).max(52).optional(), // Optional for backwards compatibility
});

export const cancellationSchema = z.object({
  lessonId: z.string().min(1, "Lesson ID is required"),
  reason: z.string().max(500).optional(),
});

// Export timezoneSchema (already defined earlier in the file)

export const timeSlotSchema = z.object({
  start: z.date(),
  end: z.date(),
  duration: z.literal(30).or(z.literal(60)),
  price: z.number().min(0),
  available: z.boolean(),
});

// Helper function for time validation
function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

// ========================================
// API Response Schemas
// ========================================
export const apiResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional(),
  message: z.string().optional(),
});

export const paginatedResponseSchema = z.object({
  data: z.array(z.any()),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
    hasNextPage: z.boolean(),
    hasPrevPage: z.boolean(),
  }),
});

// ========================================
// Checklist Fields (teacher and student checklists)
// ========================================
const checklistTitleSchema = z
  .string("Title is required")
  .trim()
  .min(1, "Title is required")
  .max(100, "Title must be 100 characters or less");

const checklistItemTitleSchema = z
  .string("Each item needs a title")
  .trim()
  .min(1, "Each item needs a title")
  .max(200, "Item titles must be 200 characters or less");

const newChecklistItemsSchema = z
  .array(z.object({ title: checklistItemTitleSchema }))
  .max(500, "A checklist can have up to 500 items");

/** Items with an ID are updated in place. Items left out are only deleted if listed for removal. */
const checklistItemChanges = {
  items: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        title: checklistItemTitleSchema,
      }),
    )
    .max(500, "A checklist can have up to 500 items")
    .optional(),
  removedItemIds: z.array(z.string().min(1)).optional(),
};

// ========================================
// Curriculum Schemas
// ========================================
export const createCurriculumSchema = z.object({
  title: checklistTitleSchema,
  description: z.string().max(500).optional(),
  isPublished: z.boolean().default(false),
  items: newChecklistItemsSchema.optional(),
});

export const updateCurriculumSchema = z.object({
  title: checklistTitleSchema.optional(),
  description: z.string().max(500).optional(),
  // No default: leaving it out must not unpublish the curriculum
  isPublished: z.boolean().optional(),
  ...checklistItemChanges,
});

export const createCurriculumSectionSchema = z.object({
  curriculumId: z.string().min(1, "Curriculum ID is required"),
  title: z.string().min(1, "Title is required").max(100),
  description: z.string().max(500).optional(),
  category: z.nativeEnum(CurriculumCategory).optional(), // Optional - not required for simple checklists
  sortOrder: z.number().min(0).default(0),
});

export const updateCurriculumSectionSchema = createCurriculumSectionSchema
  .partial()
  .extend({
    id: z.string().min(1, "Section ID is required"),
  });

export const createCurriculumItemSchema = z.object({
  sectionId: z.string().min(1, "Section ID is required"),
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(1000).optional(),
  sortOrder: z.number().min(0).default(0),
  difficulty: z.number().min(1).max(10).optional(),
  estimatedMinutes: z.number().min(1).max(300).optional(),
  resourceUrl: z.string().url().optional(),
  notes: z.string().max(2000).optional(),
});

export const updateCurriculumItemSchema = createCurriculumItemSchema
  .partial()
  .extend({
    id: z.string().min(1, "Item ID is required"),
  });

export const updateProgressSchema = z.object({
  curriculumId: z.string().min(1, "Curriculum ID is required"),
  itemId: z.string().min(1, "Item ID is required"),
  status: z.enum(ProgressStatus).default("COMPLETED"),
  // Only teachers send this. Students always update their own progress.
  studentId: z.string().min(1).optional(),
});

export const teacherProgressUpdateSchema = z.object({
  studentId: z.string().min(1, "Student ID is required"),
  curriculumId: z.string().min(1, "Curriculum ID is required"),
  itemId: z.string().min(1, "Item ID is required"),
  status: z.nativeEnum(ProgressStatus),
  teacherNotes: z.string().max(500).optional(),
});

// ========================================
// Student Checklist Schemas
// ========================================
export const createStudentChecklistSchema = z.object({
  title: checklistTitleSchema,
  items: newChecklistItemsSchema.optional(),
});

export const updateStudentChecklistSchema = z.object({
  title: checklistTitleSchema.optional(),
  isActive: z.boolean().optional(),
  ...checklistItemChanges,
});

export const createStudentChecklistItemSchema = z.object({
  checklistId: z.string().min(1, "Checklist ID is required"),
  title: checklistItemTitleSchema,
  description: z.string().max(1000).optional(),
  dueDate: z.date().optional(),
  notes: z.string().max(2000).optional(),
  resourceUrl: z
    .string()
    .refine(isHttpUrl, "Link must start with http:// or https://")
    .optional(),
  estimatedMinutes: z.number().min(1).max(300).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

// Leaves out checklistId, so an item can't be moved into someone else's checklist
export const updateStudentChecklistItemSchema = createStudentChecklistItemSchema
  .omit({ checklistId: true })
  .partial()
  .extend({
    isCompleted: z.boolean().optional(),
  });

export const toggleChecklistItemSchema = z.object({
  itemId: z.string().min(1, "Item ID is required"),
  isCompleted: z.boolean(),
});

// ========================================
// Utility Validation Functions
// ========================================
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export function validatePassword(password: string): boolean {
  // At least 8 characters, one uppercase, one lowercase, one number
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{8,}$/;
  return passwordRegex.test(password);
}

export function validateMonthFormat(month: string): boolean {
  const monthRegex = /^\d{4}-\d{2}$/;
  if (!monthRegex.test(month)) return false;

  const [year, monthNum] = month.split("-").map(Number);
  return year >= 2020 && year <= 2030 && monthNum >= 1 && monthNum <= 12;
}

// ========================================
// Error Handling Schemas
// ========================================
export const zodErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
});

export const validationErrorSchema = z.object({
  success: z.literal(false),
  errors: z.array(zodErrorSchema),
  message: z.string().default("Validation failed"),
});

// Type exports for use in components
export type LoginFormData = z.infer<typeof loginSchema>;
export type RegisterFormData = z.infer<typeof registerSchema>;
export type CreateLessonData = z.infer<typeof createLessonSchema>;
export type UpdateLessonData = z.infer<typeof updateLessonSchema>;
export type CreateLibraryItemData = z.infer<typeof createLibraryItemSchema>;
export type FolderCreateInput = z.infer<typeof createFolderSchema>;
export type FolderUpdateInput = z.infer<typeof renameFolderSchema>;
export type RecommendationInput = z.infer<typeof recommendationSchema>;
export type InvoiceInput = z.infer<typeof invoiceSchema>;
export type PaginationParams = z.infer<typeof paginationSchema>;
export type CreateCurriculumData = z.infer<typeof createCurriculumSchema>;
export type UpdateCurriculumData = z.infer<typeof updateCurriculumSchema>;
export type CreateCurriculumSectionData = z.infer<
  typeof createCurriculumSectionSchema
>;
export type CreateCurriculumItemData = z.infer<
  typeof createCurriculumItemSchema
>;
export type UpdateProgressData = z.infer<typeof updateProgressSchema>;

// ========================================
// Recurring Monthly Slot Schemas
// ========================================
export const createSlotBookingSchema = z.object({
  teacherId: z.string().min(1, "Teacher is required"),
  dayOfWeek: z
    .number()
    .min(0)
    .max(6, "Day of week must be 0-6 (Sunday-Saturday)"),
  startTime: z
    .string()
    .regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  duration: z.literal(30).or(z.literal(60)),
  startMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"),
  endMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format")
    .optional(),
});

export const updateSlotSchema = z.object({
  slotId: z.string().min(1, "Slot ID is required"),
  status: z.nativeEnum(SlotStatus).optional(),
  monthlyRate: z.number().min(0).optional(),
});

export const cancelSlotSchema = z.object({
  slotId: z.string().min(1, "Slot ID is required"),
  cancelDate: z
    .string()
    .datetime()
    .or(z.date())
    .transform((val) => new Date(val)),
  reason: z.string().max(500).optional(),
  refundAmount: z.number().min(0).optional(),
});

export const slotSubscriptionSchema = z.object({
  slotId: z.string().min(1, "Slot ID is required"),
  startMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"),
  endMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format")
    .optional(),
  monthlyRate: z.number().min(0),
  status: z.nativeEnum(SubscriptionStatus).default("ACTIVE"),
});

export const updateSubscriptionSchema = z.object({
  subscriptionId: z.string().min(1, "Subscription ID is required"),
  status: z.nativeEnum(SubscriptionStatus).optional(),
  endMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format")
    .optional(),
});

export const monthlyBillingSchema = z.object({
  subscriptionId: z.string().min(1, "Subscription ID is required"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"),
  expectedLessons: z.number().min(0),
  actualLessons: z.number().min(0).default(0),
  ratePerLesson: z.number().min(0),
  totalAmount: z.number().min(0),
  status: z.nativeEnum(BillingStatus).default("PENDING"),
});

export const updateBillingSchema = z.object({
  billingId: z.string().min(1, "Billing ID is required"),
  actualLessons: z.number().min(0).optional(),
  status: z.nativeEnum(BillingStatus).optional(),
  paymentMethod: z.string().max(50).optional(),
  paidAt: z.date().optional(),
});

export const slotAvailabilitySchema = z.object({
  teacherId: z.string().min(1, "Teacher ID is required"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"),
});

export const monthlySlotSummarySchema = z.object({
  teacherId: z.string().min(1, "Teacher ID is required"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"),
});

// Validation for monthly billing calculation
export const billingCalculationSchema = z
  .object({
    slotId: z.string().min(1, "Slot ID is required"),
    month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format"),
  })
  .refine(
    async (data) => {
      // Custom validation to ensure the month is not in the past
      const [year, monthNum] = data.month.split("-").map(Number);
      const monthDate = new Date(year, monthNum - 1, 1);
      const currentMonth = new Date();
      currentMonth.setDate(1);
      currentMonth.setHours(0, 0, 0, 0);

      return monthDate >= currentMonth;
    },
    {
      message: "Cannot calculate billing for past months",
      path: ["month"],
    }
  );

// Export additional type definitions for recurring slots
export type CreateSlotBookingData = z.infer<typeof createSlotBookingSchema>;
export type UpdateSlotData = z.infer<typeof updateSlotSchema>;
export type CancelSlotData = z.infer<typeof cancelSlotSchema>;
export type SlotSubscriptionData = z.infer<typeof slotSubscriptionSchema>;
export type UpdateSubscriptionData = z.infer<typeof updateSubscriptionSchema>;
export type MonthlyBillingData = z.infer<typeof monthlyBillingSchema>;
export type UpdateBillingData = z.infer<typeof updateBillingSchema>;
export type SlotAvailabilityParams = z.infer<typeof slotAvailabilitySchema>;
export type MonthlySlotSummaryParams = z.infer<typeof monthlySlotSummarySchema>;

// ========================================
// Admin API Schemas
// ========================================

/**
 * Schema for admin creating a new student
 */
export const createStudentSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  teacherId: z.string().min(1, "Teacher ID is required"),
  instrument: z.string().min(1).max(50).default("guitar"),
  goals: z.string().max(1000).optional().or(z.literal("")),
  parentEmail: z
    .string()
    .email("Invalid parent email address")
    .optional()
    .or(z.literal("")),
  phoneNumber: z.string().optional().or(z.literal("")),
  sendInviteEmail: z.boolean().optional().default(false),
});

/** Schema for a teacher adding their own student */
export const inviteStudentSchema = createStudentSchema.extend({
  isStoreStudent: z.boolean().optional().default(false),
});

/**
 * Schema for teacher updating student profile
 * Allows editing: name, email, status, instrument, and goals
 * Teacher ID is locked to prevent reassignment
 */
export const updateStudentByTeacherSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Please enter a valid email address"),
  isActive: z.boolean(),
  instrument: z.string().min(1, "Instrument is required").max(50),
  goals: z
    .string()
    .max(1000)
    .optional()
    .or(z.literal(""))
    .transform((val) => (val === "" ? null : val)),
});

/**
 * Schema for admin creating a new teacher
 */
export const createTeacherSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/,
      "Password must contain uppercase, lowercase, number, and special character"
    ),
  bio: z.string().max(2000).optional(),
  hourlyRate: z.number().min(10).max(500).optional(),
  timezone: z.string().default("America/Chicago"),
  phoneNumber: z
    .string()
    .regex(/^[\+]?[\d\s\-\(\)]{10,}$/, "Invalid phone number format")
    .optional(),
  venmoHandle: z.string().max(50).optional(),
  paypalEmail: z.string().email("Invalid PayPal email").optional(),
  zelleEmail: z.string().max(100).optional(),
});

/**
 * Schema for admin settings updates
 */
export const adminSettingsSchema = z.object({
  systemName: z.string().min(1).max(100).optional(),
  maintenanceMode: z.boolean().optional(),
  allowNewRegistrations: z.boolean().optional(),
  defaultTimezone: z.string().optional(),
  maxStudentsPerTeacher: z.number().int().min(1).max(100).optional(),
  sessionTimeoutMinutes: z.number().int().min(15).max(480).optional(),
});

/**
 * Schema for bulk operations
 */
export const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "At least one ID is required"),
});

export const bulkUpdateSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "At least one ID is required"),
  updates: z.record(z.string(), z.unknown()),
});

/**
 * Schema for ID path parameters
 */
export const idParamSchema = z.object({
  id: z.string().uuid("Invalid ID format"),
});

/**
 * Schema for toggle status operations
 */
export const toggleStatusSchema = z.object({
  isActive: z.boolean(),
});

// Export types for the new schemas
export type CreateStudentData = z.infer<typeof createStudentSchema>;
export type UpdateStudentByTeacherData = z.infer<
  typeof updateStudentByTeacherSchema
>;
export type CreateTeacherData = z.infer<typeof createTeacherSchema>;
export type AdminSettingsData = z.infer<typeof adminSettingsSchema>;
export type BulkDeleteData = z.infer<typeof bulkDeleteSchema>;
export type BulkUpdateData = z.infer<typeof bulkUpdateSchema>;
export type IdParam = z.infer<typeof idParamSchema>;
export type ToggleStatusData = z.infer<typeof toggleStatusSchema>;

// ============================================================================
// STUDENT TRANSFERS AND STORES
// ============================================================================

const inviteEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address");

export const transferOfferSchema = z.object({
  studentId: z.string().min(1, "Student is required"),
  toEmail: inviteEmailSchema,
  sharesHistory: z.boolean().default(false),
});

export const respondToInviteSchema = z.object({
  token: z.string().min(1, "This link is incomplete"),
  action: z.enum(["accept", "decline"]),
});

export const shareHistorySchema = z.object({ sharesHistory: z.boolean() });

export const createStoreSchema = z.object({
  name: z.string().trim().min(2, "Store name is required").max(100),
  ownerEmail: inviteEmailSchema,
});

export const updateStoreSchema = z.union([
  z.object({ isActive: z.boolean() }),
  z.object({ ownerTeacherId: z.string().min(1) }),
]);

export const storeInvitationSchema = z.object({ email: inviteEmailSchema });

export const storeTransferSchema = z.object({
  students: z
    .array(z.object({ studentId: z.string(), fromTeacherId: z.string() }))
    .min(1, "Select at least one student")
    .max(100),
  toTeacherId: z.string().min(1, "Choose a teacher"),
});

export const storeInvoiceSchema = z.object({
  teacherId: z.string().min(1, "Choose a teacher"),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month"),
  dueDate: z.iso.date("Choose a due date"),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1, "Describe each item").max(200),
        /** Cents */
        amount: z
          .number()
          .int()
          .min(1, "Each amount must be more than $0")
          .max(10_000_000, "That amount is too large"),
      }),
    )
    .min(1, "Add at least one item")
    .max(50),
});

export const updateStoreInvoiceSchema = z.discriminatedUnion("action", [
  storeInvoiceSchema
    .omit({ teacherId: true })
    .extend({ action: z.literal("edit") }),
  z.object({
    action: z.literal("pay"),
    paymentMethod: z.string().trim().min(1, "Choose a payment method").max(50),
    paymentNotes: z.string().trim().max(500).optional(),
  }),
  z.object({ action: z.literal("cancel") }),
]);
