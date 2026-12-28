"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TeacherSelectProps {
  label: string;
  value: string;
  onChange: (teacherId: string) => void;
  teachers: { teacherId: string; name: string }[];
  emptyMessage: string;
}

export function TeacherSelect({
  label,
  value,
  onChange,
  teachers,
  emptyMessage,
}: TeacherSelectProps) {
  const id = useId();
  if (teachers.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="mt-1">
          <SelectValue placeholder="Choose a teacher" />
        </SelectTrigger>
        <SelectContent>
          {teachers.map((teacher) => (
            <SelectItem key={teacher.teacherId} value={teacher.teacherId}>
              {teacher.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
