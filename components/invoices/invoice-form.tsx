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
  FileText,
  DollarSign,
  User as UserIcon,
} from "lucide-react";
import { formatCents } from "@/lib/money";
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

  const selectedStudent = students.find((s) => s.id === selectedStudentId);

  return (
    <Card className="p-6">
      <div className="flex items-center space-x-2 mb-6">
        <FileText className="h-5 w-5 text-muted-foreground" />
        <h3 className="text-lg font-semibold text-foreground">
          Create New Invoice
        </h3>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center space-x-2 mb-6">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Student and Month Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                className="pl-10"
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

        <div>
          <Label htmlFor="dueDate">Due Date *</Label>
          <div className="relative mt-2">
            <Input
              id="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="pl-10"
              required
            />
          </div>
        </div>

        {/* Lesson Selection */}
        {selectedStudentId &&
          selectedStudentId !== "custom" &&
          selectedMonth && (
            <>
              <Separator />
              <div>
                <h4 className="font-medium text-foreground mb-4">
                  Lessons for {selectedStudent?.user.name} -{" "}
                  {selectedMonth
                    ? format(
                        new Date(parseInt(selectedMonth.split("-")[0]), parseInt(selectedMonth.split("-")[1]) - 1, 1),
                        "MMMM yyyy"
                      )
                    : ""}
                </h4>

                {loadingLessons ? (
                  <div className="text-center py-4 text-muted-foreground">
                    Loading lessons...
                  </div>
                ) : availableLessons.length > 0 ? (
                  <div className="space-y-2 mb-4">
                    {availableLessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="flex items-center space-x-3 p-3 bg-muted/30 rounded-lg"
                      >
                        <Checkbox
                          checked={lesson.selected}
                          onCheckedChange={() =>
                            toggleLessonSelection(lesson.id)
                          }
                        />
                        <div className="flex-1">
                          <p className="font-medium text-sm">
                            {format(lesson.date, "MMM d, yyyy")} -{" "}
                            {lesson.duration} minutes
                            {!isBilledByDefault(lesson.status) && " (missed)"}
                          </p>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {formatCents(lesson.price)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 text-muted-foreground">
                    No lessons left to bill for this month.
                  </div>
                )}
              </div>
            </>
          )}

        {/* Invoice Items */}
        <Separator />
        <div>
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-medium text-foreground">Invoice Items</h4>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addCustomItem}
            >
              <Plus className="h-3 w-3 mr-1" />
              Add Custom Item
            </Button>
          </div>

          {items.length > 0 ? (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 gap-4 items-end p-4 bg-muted/20 rounded-lg"
                >
                  <div className="col-span-12 md:col-span-4">
                    <Label>Description</Label>
                    <Input
                      value={item.description}
                      onChange={(e) =>
                        updateItem(item.id, "description", e.target.value)
                      }
                      className="mt-1"
                      required
                    />
                  </div>

                  <div className="col-span-4 md:col-span-2">
                    <Label>Qty</Label>
                    <Input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(
                          item.id,
                          "quantity",
                          parseInt(e.target.value) || 1
                        )
                      }
                      className="mt-1"
                      required
                    />
                  </div>

                  <div className="col-span-8 md:col-span-2">
                    <Label>Rate</Label>
                    <div className="relative mt-1">
                      <DollarSign className="absolute left-2 top-1/2 transform -translate-y-1/2 text-muted-foreground h-3 w-3" />
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.rateDisplay}
                        onChange={(e) =>
                          updateItem(item.id, "rateDisplay", e.target.value)
                        }
                        className="pl-8"
                        required
                      />
                    </div>
                  </div>

                  <div className="col-span-8 sm:col-span-9 md:col-span-2">
                    <Label>Amount</Label>
                    <p className="mt-1 px-3 py-2 bg-muted text-sm">
                      ${(item.amount / 100).toFixed(2)}
                    </p>
                  </div>

                  <div className="col-span-4 sm:col-span-3 md:col-span-2 text-right md:text-left">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => removeItem(item.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}

              {/* Total */}
              <div className="flex justify-end">
                <div className="bg-muted/30 rounded-lg p-4">
                  <div className="flex w-full justify-between items-center gap-4 sm:w-auto sm:min-w-[200px]">
                    <span className="font-semibold">Total:</span>
                    <span className="font-semibold text-lg">
                      ${(calculateTotal() / 100).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No items added. Select lessons above or add custom items.
            </div>
          )}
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

        {/* Submit */}
        <div className="flex flex-wrap justify-end gap-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.back()}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isLoading || items.length === 0}>
            {isLoading ? "Creating..." : "Create Invoice"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
