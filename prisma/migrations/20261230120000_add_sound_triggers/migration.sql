-- CreateTable
CREATE TABLE "SoundTrigger" (
    "id" SERIAL NOT NULL,
    "streamerId" TEXT NOT NULL,
    "soundId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SoundTrigger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SoundTrigger_streamerId_id_idx" ON "SoundTrigger"("streamerId", "id");

-- AddForeignKey
ALTER TABLE "SoundTrigger" ADD CONSTRAINT "SoundTrigger_streamerId_fkey" FOREIGN KEY ("streamerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoundTrigger" ADD CONSTRAINT "SoundTrigger_soundId_fkey" FOREIGN KEY ("soundId") REFERENCES "Sound"("id") ON DELETE CASCADE ON UPDATE CASCADE;
