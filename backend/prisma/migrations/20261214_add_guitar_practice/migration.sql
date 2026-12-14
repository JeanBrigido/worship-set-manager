-- CreateTable
CREATE TABLE "GuitarPracticeEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "seconds" INTEGER NOT NULL,
    "details" JSONB NOT NULL,
    "clientUpdatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuitarPracticeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuitarDrillStat" (
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "stat" JSONB NOT NULL,
    "clientUpdatedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuitarDrillStat_pkey" PRIMARY KEY ("userId","itemId")
);

-- CreateIndex
CREATE INDEX "GuitarPracticeEntry_userId_updatedAt_idx" ON "GuitarPracticeEntry"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "GuitarDrillStat_userId_updatedAt_idx" ON "GuitarDrillStat"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "GuitarPracticeEntry" ADD CONSTRAINT "GuitarPracticeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuitarDrillStat" ADD CONSTRAINT "GuitarDrillStat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

