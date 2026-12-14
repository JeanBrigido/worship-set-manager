-- CreateEnum
CREATE TYPE "GuitarSongSource" AS ENUM ('paste', 'chordpro', 'link', 'setmanager', 'seed');

-- CreateEnum
CREATE TYPE "GuitarSongKind" AS ENUM ('song', 'progression');

-- CreateTable
CREATE TABLE "GuitarSong" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "artist" TEXT,
    "key" TEXT NOT NULL,
    "capo" INTEGER NOT NULL DEFAULT 0,
    "tempo" INTEGER,
    "timeSignature" TEXT,
    "chart" JSONB NOT NULL,
    "source" "GuitarSongSource" NOT NULL,
    "sourceUrl" TEXT,
    "setManagerSongVersionId" TEXT,
    "kind" "GuitarSongKind" NOT NULL DEFAULT 'song',
    "clientUpdatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuitarSong_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GuitarSong_userId_updatedAt_idx" ON "GuitarSong"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "GuitarSong" ADD CONSTRAINT "GuitarSong_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

