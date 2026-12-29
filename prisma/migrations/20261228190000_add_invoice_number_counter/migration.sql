-- AlterTable
ALTER TABLE "TeacherProfile" ADD COLUMN     "lastInvoiceNumber" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastInvoiceYear" INTEGER NOT NULL DEFAULT 0;

-- Give repeated numbers a suffix: the oldest INV-2026-012 keeps its number and
-- the next becomes INV-2026-012-2. It loops in case a new number is taken too.
-- Invoices made by hand were all saved as created at midnight, so invoices from
-- the same day are ordered by ID, which starts with the time.
DO $$
BEGIN
  LOOP
    UPDATE "Invoice" AS invoice
    SET "invoiceNumber" = invoice."invoiceNumber" || '-' || ranked.copy
    FROM (
      SELECT "id", row_number() OVER (
        PARTITION BY "teacherId", "invoiceNumber"
        ORDER BY "createdAt"::date, "id"
      ) AS copy
      FROM "Invoice"
    ) AS ranked
    WHERE ranked."id" = invoice."id" AND ranked.copy > 1;
    EXIT WHEN NOT FOUND;
  END LOOP;
END $$;

-- Continue from each teacher's highest number in their latest year
UPDATE "TeacherProfile" AS teacher
SET "lastInvoiceYear" = latest.year, "lastInvoiceNumber" = latest.number
FROM (
  SELECT DISTINCT ON ("teacherId")
    "teacherId", parts[1]::int AS year, parts[2]::int AS number
  FROM (
    SELECT "teacherId",
      regexp_match("invoiceNumber", '^INV-(\d{4})-(\d{1,9})(?:-|$)') AS parts
    FROM "Invoice"
  ) AS numbered
  WHERE parts IS NOT NULL
  ORDER BY "teacherId", year DESC, number DESC
) AS latest
WHERE latest."teacherId" = teacher."id";

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_teacherId_invoiceNumber_key" ON "Invoice"("teacherId", "invoiceNumber");
