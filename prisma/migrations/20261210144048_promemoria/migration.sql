-- CreateTable
CREATE TABLE "Promemoria" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "inizio" TEXT,
    "minuti" INTEGER NOT NULL DEFAULT 30,
    "titolo" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promemoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Promemoria_userId_data_idx" ON "Promemoria"("userId", "data");

-- AddForeignKey
ALTER TABLE "Promemoria" ADD CONSTRAINT "Promemoria_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
