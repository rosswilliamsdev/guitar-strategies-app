"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { format, addDays, startOfMonth, endOfMonth } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  Plus,
  Trash2,
  DollarSign,
  User as UserIcon,
} from "lucide-react";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { InvoiceInput } from "@/lib/validations";
import type { BillableLesson, StudentProfile, User } from "@/types";

interface InvoiceFormProps {
  teacherId: string;
  students: (StudentProfile & { user: User })[];
  defaultStudentId?: string;
  defaultMonth?: string;
  /** Starting rate for a custom item, in cents */
  defaultRate: number;
}

interface LessonForInvoice extends Omit<BillableLesson, "date"> {
  date: Date;
  selected: boolean;
}

interface InvoiceItemForm {
  id: string;
  description: string;
  lessonId?: string;
  lessonDate?: Date;
  quantity: number;
  rate: number; // in cents
  rateDisplay: string; // for display purposes
  amount: number; // in cents
}

/** Missed lessons are offered but left out by default, since not everyone bills them. */
const isBilledByDefault = (status: BillableLesson["status"]) =>
  status === "SCHEDULED" || status === "COMPLETED";

const toInvoiceItem = (lesson: LessonForInvoice): InvoiceItemForm => ({
  id: `lesson-${lesson.id}`,
  description: `Guitar Lesson - ${format(lesson.date, "MMM d, yyyy")}`,
  lessonId: lesson.id,
  lessonDate: lesson.date,
  quantity: 1,
  rate: lesson.price,
  rateDisplay: (lesson.price / 100).toFixed(2),
  amount: lesson.price,
});

export function InvoiceForm({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  teacherId: _,
  students,
  defaultStudentId,
  defaultMonth,
  defaultRate,
}: InvoiceFormProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>("");

  // Form state
  const [selectedStudentId, setSelectedStudentId] = useState(
    defaultStudentId || ""
  );
  const [selectedMonth, setSelectedMonth] = useState(
    defaultMonth || format(new Date(), "yyyy-MM")
  );
  const [dueDate, setDueDate] = useState(
    format(addDays(new Date(), 14), "yyyy-MM-dd")
  );
  const [notes, setNotes] = useState("");

  // Custom invoice fields
  const [customFullName, setCustomFullName] = useState("");
  const [customEmail, setCustomEmail] = useState("");

  // Lessons and items
  const [availableLessons, setAvailableLessons] = useState<LessonForInvoice[]>(
    []
  );
  const [items, setItems] = useState<InvoiceItemForm[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);
  // The lesson whose description, quantity and rate are open
  const [editingId, setEditingId] = useState<string | null>(null);

  // Load the lessons still to be billed when the student or month changes
  useEffect(() => {
    // Keep custom items, but not another student's or month's lessons
    setAvailableLessons([]);
    setItems((current) => current.filter((item) => !item.lessonId));
    if (!selectedStudentId || selectedStudentId === "custom" || !selectedMonth) {
      setLoadingLessons(false);
      return;
    }

    const controller = new AbortController();
    const loadLessons = async () => {
      setLoadingLessons(true);
      setError("");
      try {
        // Parse YYYY-MM as a local date to avoid timezone shifts
        const [year, month] = selectedMonth.split("-").map(Number);
        const start = new Date(year, month - 1, 1);
        const query = new URLSearchParams({
          studentId: selectedStudentId,
          from: startOfMonth(start).toISOString(),
          to: endOfMonth(start).toISOString(),
        });
        const response = await fetch(`/api/invoices/billable-lessons?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);

        const lessons = (result.data as BillableLesson[]).map((lesson) => ({
          ...lesson,
          date: new Date(lesson.date),
          selected: isBilledByDefault(lesson.status),
        }));
        if (controller.signal.aborted) return;
        setAvailableLessons(lessons);
        setItems((current) => [
          ...lessons.filter((lesson) => lesson.selected).map(toInvoiceItem),
          ...current,
        ]);
      } catch {
        if (!controller.signal.aborted) {
          setError("Couldn't load this student's lessons. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) setLoadingLessons(false);
      }
    };
    loadLessons();

    return () => controller.abort();
  }, [selectedStudentId, selectedMonth]);

  const addCustomItem = () => {
    const newItem: InvoiceItemForm = {
      id: `custom-${Date.now()}`,
      description: "",
      quantity: 1,
      rate: defaultRate,
      rateDisplay: (defaultRate / 100).toFixed(2),
      amount: defaultRate,
    };
    setItems([...items, newItem]);
  };

  const updateItem = (
    id: string,
    field: keyof InvoiceItemForm,
    value: string | number | Date | undefined,
  ) => {
    setItems(
      items.map((item) => {
        if (item.id === id) {
          const updated = { ...item, [field]: value };

          // Handle rate display updates specially
          if (field === "rateDisplay" && typeof value === "string") {
            const numericValue = parseFloat(value) || 0;
            updated.rate = Math.round(numericValue * 100);
            updated.amount = updated.quantity * updated.rate;
          }
          // Recalculate amount when quantity changes
          else if (field === "quantity") {
            updated.amount = updated.quantity * updated.rate;
          }
          // Direct rate updates (from lesson items)
          else if (field === "rate") {
            updated.rateDisplay = (updated.rate / 100).toFixed(2);
            updated.amount = updated.quantity * updated.rate;
          }

          return updated;
        }
        return item;
      }),
    );
  };

  const removeItem = (id: string) => {
    setItems(items.filter((item) => item.id !== id));
  };

  const toggleLessonSelection = (lessonId: string) => {
    setAvailableLessons((lessons) =>
      lessons.map((lesson) =>
        lesson.id === lessonId
          ? { ...lesson, selected: !lesson.selected }
          : lesson
      )
    );

    // Update items based on selection
    const lesson = availableLessons.find((l) => l.id === lessonId);
    if (lesson?.selected) {
      // Remove item for this lesson
      setItems(items.filter((item) => item.lessonId !== lessonId));
    } else if (lesson) {
      setItems([...items, toInvoiceItem(lesson)]);
    }
  };

  const calculateTotal = () => {
    return items.reduce((sum, item) => sum + item.amount, 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      // Prepare the request body
      // Parse dueDate as local date to avoid timezone shifts
      const [year, month, day] = dueDate.split("-");
      const localDueDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));

      const requestBody: InvoiceInput & { notes: string } = {
        month: selectedMonth,
        dueDate: localDueDate.toISOString(),
        items: items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          rate: item.rate,
          lessonDate: item.lessonDate?.toISOString(),
          lessonId: item.lessonId,
        })),
        notes,
        // Add either studentId or custom invoice fields
        ...(selectedStudentId === "custom"
          ? {
              customFullName,
              customEmail,
            }
          : {
              studentId: selectedStudentId,
            }),
      };

      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create invoice");
      }

      const { data: invoice } = await response.json();

      // Redirect to the created invoice
      router.push(`/invoices/${invoice.id}`);
    } catch (error) {
      if (error instanceof Error) {
        setError(error instanceof Error ? error.message : String(error));
      } else {
        setError("An unexpected error occurred");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const hasStudent = selectedStudentId !== "" && selectedStudentId !== "custom";
  const selectedStudent = students.find((s) => s.id === selectedStudentId);

  return (
    <Card className="p-4 sm:p-6">
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2 mb-6">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Student and Month Selection */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <Label htmlFor="student">Student *</Label>
            <Select
              value={selectedStudentId}
              onValueChange={(value) => {
                setSelectedStudentId(value);
                // Clear custom fields when switching away from custom
                if (value !== "custom") {
                  setCustomFullName("");
                  setCustomEmail("");
                }
              }}
            >
              <SelectTrigger className="mt-2">
                <div className="flex items-center space-x-2">
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                  <SelectValue placeholder="Select student" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">
                  <span className="font-medium">
                    Custom Invoice (Non-System Student)
                  </span>
                </SelectItem>
                <Separator className="my-1" />
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.user.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="month">Month *</Label>
            <div className="relative mt-2">
              <Input
                id="month"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="dueDate">Due Date *</Label>
            <div className="relative mt-2">
              <Input
                id="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        {/* Custom Invoice Fields */}
        {selectedStudentId === "custom" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="fullName">Full Name *</Label>
              <Input
                id="fullName"
                type="text"
                value={customFullName}
                onChange={(e) => setCustomFullName(e.target.value)}
                placeholder="Enter student's full name"
                className="mt-2"
                required={selectedStudentId === "custom"}
              />
            </div>
            <div>
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                placeholder="Enter student's email address"
                className="mt-2"
                required={selectedStudentId === "custom"}
              />
            </div>
          </div>
        )}

        <Separator />
        <div>
          <div className="mb-2 flex items-center justify-between gap-4">
            <h2 className="font-medium text-foreground">Lessons and Items</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addCustomItem}
            >
              <Plus />
              Add Item
            </Button>
          </div>

          {loadingLessons && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Loading lessons...
            </p>
          )}
          {hasStudent && !loadingLessons && availableLessons.length === 0 && (
            <p className="py-4 text-sm text-muted-foreground">
              {selectedStudent?.user.name} has no lessons left to bill for this
              month.
            </p>
          )}
          {!selectedStudentId && items.length === 0 && (
            <p className="py-4 text-sm text-muted-foreground">
              Choose a student to see their lessons, or add an item.
            </p>
          )}

          <ul className="divide-y">
            {availableLessons.map((lesson) => {
              const item = items.find(({ lessonId }) => lessonId === lesson.id);
              const day = format(lesson.date, "MMM d, yyyy");
              // Never hide a field that still needs filling in
              const isEditing =
                item && (editingId === item.id || !item.description.trim());
              return (
                <li key={lesson.id} className="py-1">
                  <div className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={`lesson-${lesson.id}`}
                      checked={lesson.selected}
                      onCheckedChange={() => toggleLessonSelection(lesson.id)}
                    />
                    <label
                      htmlFor={`lesson-${lesson.id}`}
                      className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center text-sm"
                    >
                      <span className="font-medium">{day}</span>
                      <span className="text-muted-foreground">
                        {lesson.duration} min
                        {!isBilledByDefault(lesson.status) && " (missed)"}
                      </span>
                    </label>
                    <span
                      className={cn(
                        "text-sm tabular-nums",
                        item ? "font-medium" : "text-muted-foreground",
                      )}
                    >
                      {formatCents(item ? item.amount : lesson.price)}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!item}
                      aria-expanded={Boolean(isEditing)}
                      aria-label={`Edit the ${day} lesson`}
                      onClick={() =>
                        setEditingId(isEditing ? null : (item?.id ?? null))
                      }
                    >
                      {isEditing ? "Done" : "Edit"}
                    </Button>
                  </div>
                  {isEditing && (
                    <ItemFields item={item} onChange={updateItem} />
                  )}
                </li>
              );
            })}
            {items
              .filter((item) => !item.lessonId)
              .map((item) => (
                <li key={item.id} className="py-3">
                  <ItemFields
                    item={item}
                    onChange={updateItem}
                    onRemove={() => removeItem(item.id)}
                  />
                </li>
              ))}
          </ul>
        </div>

        {/* Notes */}
        <div>
          <Label htmlFor="notes">Notes (Optional)</Label>
          <Textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional notes for this invoice..."
            className="mt-2"
          />
        </div>

        {/* Stays in view on phones, where the list can be long */}
        <div className="sticky bottom-0 -mx-4 !-mb-4 flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t bg-white p-4 sm:-mx-6 sm:!-mb-6 sm:px-6 md:static">
          <p>
            <span className="block text-xs text-muted-foreground">Total</span>
            <span className="text-lg font-semibold tabular-nums">
              {formatCents(calculateTotal())}
            </span>
          </p>
          <div className="ml-auto flex gap-2">
            <Button
              type="button"
              variant="secondary"
              className="px-3 sm:px-4"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || items.length === 0}>
              {isLoading ? "Creating..." : "Create Invoice"}
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}

interface ItemFieldsProps {
  item: InvoiceItemForm;
  onChange: (
    id: string,
    field: "description" | "quantity" | "rateDisplay",
    value: string | number,
  ) => void;
  /** For items that aren't lessons, which are unchecked instead */
  onRemove?: () => void;
}

function ItemFields({ item, onChange, onRemove }: ItemFieldsProps) {
  return (
    <div className="grid grid-cols-[1fr_2fr_auto] items-end gap-3 rounded-lg bg-muted/50 p-3 sm:grid-cols-[minmax(0,1fr)_5rem_8rem_auto]">
      <div className="col-span-3 sm:col-span-1">
        <Label htmlFor={`${item.id}-description`}>Description</Label>
        <Input
          id={`${item.id}-description`}
          value={item.description}
          onChange={(e) => onChange(item.id, "description", e.target.value)}
          className="mt-1"
          required
        />
      </div>
      <div>
        <Label htmlFor={`${item.id}-quantity`}>Qty</Label>
        <Input
          id={`${item.id}-quantity`}
          type="number"
          min="1"
          value={item.quantity}
          onChange={(e) =>
            onChange(item.id, "quantity", parseInt(e.target.value) || 1)
          }
          className="mt-1"
          required
        />
      </div>
      <div>
        <Label htmlFor={`${item.id}-rate`}>Rate</Label>
        <div className="relative mt-1">
          <DollarSign className="absolute left-3 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={`${item.id}-rate`}
            type="number"
            step="0.01"
            min="0"
            value={item.rateDisplay}
            onChange={(e) => onChange(item.id, "rateDisplay", e.target.value)}
            className="pl-8"
            required
          />
        </div>
      </div>
      {onRemove && (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          onClick={onRemove}
          aria-label={`Remove ${item.description || "item"}`}
          className="text-red-600 hover:text-red-700"
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );
}
