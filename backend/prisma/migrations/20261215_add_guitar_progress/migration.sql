-- CreateTable
CREATE TABLE "GuitarProgress" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "clientUpdatedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuitarProgress_pkey" PRIMARY KEY ("userId","key")
);

-- CreateIndex
CREATE INDEX "GuitarProgress_userId_updatedAt_idx" ON "GuitarProgress"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "GuitarProgress" ADD CONSTRAINT "GuitarProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
