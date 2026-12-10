-- Le categorie passano da globali a definite per cliente.
-- Ogni categoria già usata da interventi viene copiata per ciascun cliente che la usa e gli
-- interventi vengono collegati alla copia; le categorie globali vengono poi rimosse.

-- AlterTable
ALTER TABLE "Categoria" ADD COLUMN "clienteId" TEXT;

-- DropIndex
DROP INDEX "Categoria_nome_key";

-- Copie per cliente delle categorie usate
INSERT INTO "Categoria" ("id", "clienteId", "nome")
SELECT DISTINCT 'cat_' || md5(i."clienteId" || ':' || c."id"), i."clienteId", c."nome"
FROM "Intervento" i
JOIN "Categoria" c ON c."id" = i."categoriaId"
WHERE c."clienteId" IS NULL;

UPDATE "Intervento" i
SET "categoriaId" = 'cat_' || md5(i."clienteId" || ':' || i."categoriaId")
FROM "Categoria" c
WHERE c."id" = i."categoriaId" AND c."clienteId" IS NULL;

DELETE FROM "Categoria" WHERE "clienteId" IS NULL;

ALTER TABLE "Categoria" ALTER COLUMN "clienteId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_clienteId_nome_key" ON "Categoria"("clienteId", "nome");

-- AddForeignKey
ALTER TABLE "Categoria" ADD CONSTRAINT "Categoria_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;
