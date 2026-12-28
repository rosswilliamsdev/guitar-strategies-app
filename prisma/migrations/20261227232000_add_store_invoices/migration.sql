-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "lastInvoiceNumber" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "StoreInvoice" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "teacherId" TEXT,
    "teacherName" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'SENT',
    "total" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3),
    "paymentMethod" TEXT,
    "paymentNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreInvoiceItem" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "StoreInvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreInvoice_teacherId_idx" ON "StoreInvoice"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreInvoice_storeId_invoiceNumber_key" ON "StoreInvoice"("storeId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "StoreInvoiceItem_invoiceId_idx" ON "StoreInvoiceItem"("invoiceId");

-- AddForeignKey
ALTER TABLE "StoreInvoice" ADD CONSTRAINT "StoreInvoice_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreInvoice" ADD CONSTRAINT "StoreInvoice_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "TeacherProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreInvoiceItem" ADD CONSTRAINT "StoreInvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "StoreInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

