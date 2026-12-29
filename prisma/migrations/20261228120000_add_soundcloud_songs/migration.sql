-- AlterTable
ALTER TABLE "Song" ALTER COLUMN "youtubeId" DROP NOT NULL,
ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'youtube',
ADD COLUMN "soundcloudUrl" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Song_soundcloudUrl_key" ON "Song"("soundcloudUrl");
