-- CreateTable
CREATE TABLE "StudentTransfer" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fromTeacherId" TEXT NOT NULL,
    "toTeacherId" TEXT NOT NULL,
    "transferredByUserId" TEXT NOT NULL,
    "sharesHistory" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentTransferOffer" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fromTeacherId" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "sharesHistory" BOOLEAN NOT NULL DEFAULT false,
    "expires" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentTransferOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentTransfer_studentId_createdAt_idx" ON "StudentTransfer"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentTransfer_fromTeacherId_idx" ON "StudentTransfer"("fromTeacherId");

-- CreateIndex
CREATE INDEX "StudentTransfer_toTeacherId_idx" ON "StudentTransfer"("toTeacherId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentTransferOffer_studentId_key" ON "StudentTransferOffer"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentTransferOffer_tokenHash_key" ON "StudentTransferOffer"("tokenHash");

-- CreateIndex
CREATE INDEX "StudentTransferOffer_fromTeacherId_idx" ON "StudentTransferOffer"("fromTeacherId");

-- AddForeignKey
ALTER TABLE "StudentTransfer" ADD CONSTRAINT "StudentTransfer_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransfer" ADD CONSTRAINT "StudentTransfer_fromTeacherId_fkey" FOREIGN KEY ("fromTeacherId") REFERENCES "TeacherProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransfer" ADD CONSTRAINT "StudentTransfer_toTeacherId_fkey" FOREIGN KEY ("toTeacherId") REFERENCES "TeacherProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransferOffer" ADD CONSTRAINT "StudentTransferOffer_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransferOffer" ADD CONSTRAINT "StudentTransferOffer_fromTeacherId_fkey" FOREIGN KEY ("fromTeacherId") REFERENCES "TeacherProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

