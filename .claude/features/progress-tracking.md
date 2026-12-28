# Progress Tracking: Curriculums vs Checklists

## Two Systems

### Curriculums (Teacher-Created Learning Paths)

- **Model**: `Curriculum` with `teacherId`
- **Ownership**: Created and owned by teachers
- **Scope**: Can be assigned to multiple students
- **Progress**: `StudentCurriculumProgress` → `StudentItemProgress`
- **Statuses**: `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `NEEDS_REVIEW`
- **Use Case**: Standardized learning paths, technique progressions, theory curricula

### Checklists (Student-Specific Task Lists)

- **Model**: `StudentChecklist` with `studentId`
- **Ownership**: Created by student OR teacher (`createdByRole` field)
- **Scope**: Always belong to a specific student
- **Progress**: `StudentChecklistItem` with `isCompleted` + `completedAt`
- **Use Case**: Personalized practice goals, performance pieces, student-specific objectives

## Lesson Integration

When logging lessons, teachers can mark items completed from BOTH systems. The lesson form combines these as "Practice Progress" since both represent things worked on during the lesson.

**Technical Details:**
- **Database Field**: `Lesson.checklistItems` — JSON string array of item IDs
- **Contains**: IDs from both `CurriculumItem` and `StudentChecklistItem`
- **Distinction**: Check `createdByRole === "TEACHER"` for curriculum vs checklist
- **API Routes**: `/api/curriculums/progress` (POST) and `/api/student-checklists/items/{id}` (PUT)

## Naming Convention

| Context | Name | Location |
|---------|------|----------|
| Teacher learning paths | `Curriculum` | Prisma models |
| Student tasks | `Checklist` | Prisma models |
| Code handling both | `StudentProgressItem` | `types/index.ts` |
| User-facing UI | "Practice Progress" | Lesson logging interface |
| Database field | `checklistItems` | `Lesson` model |
