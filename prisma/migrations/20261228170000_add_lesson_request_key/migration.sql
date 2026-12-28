-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "requestKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Lesson_teacherId_requestKey_key" ON "Lesson"("teacherId", "requestKey");
