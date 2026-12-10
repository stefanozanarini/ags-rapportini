-- AlterTable
ALTER TABLE "User" ADD COLUMN     "colore" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_colore_key" ON "User"("colore");
