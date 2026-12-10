-- CreateEnum
CREATE TYPE "Ruolo" AS ENUM ('TECNICO', 'ADMIN');

-- CreateEnum
CREATE TYPE "StatoChiamata" AS ENUM ('APERTA', 'IN_CORSO', 'CHIUSA');

-- CreateEnum
CREATE TYPE "Priorita" AS ENUM ('BASSA', 'NORMALE', 'ALTA', 'URGENTE');

-- CreateEnum
CREATE TYPE "Modo" AS ENUM ('ONSITE', 'REMOTO');

-- CreateEnum
CREATE TYPE "TipoIntervento" AS ENUM ('STANDARD', 'PROGETTO');

-- CreateEnum
CREATE TYPE "StatoRapportino" AS ENUM ('DA_INVIARE', 'INVIATO', 'CHIUSO');

-- CreateEnum
CREATE TYPE "Fonte" AS ENUM ('MAIL_RICEVUTA', 'MAIL_INVIATA', 'CALENDARIO', 'WHATSAPP', 'SMS', 'TELEFONATA');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "ruolo" "Ruolo" NOT NULL DEFAULT 'TECNICO',
    "nomeRapportini" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "emailRapportini" TEXT,
    "domini" TEXT[],
    "telefoni" TEXT[],
    "attivo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sede" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Sede_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Progetto" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Progetto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Categoria" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Categoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Chiamata" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "richiedente" TEXT,
    "contatto" TEXT,
    "oggetto" TEXT NOT NULL,
    "descrizione" TEXT,
    "priorita" "Priorita" NOT NULL DEFAULT 'NORMALE',
    "stato" "StatoChiamata" NOT NULL DEFAULT 'APERTA',
    "assegnatoAId" TEXT,
    "apertaIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chiusaIl" TIMESTAMP(3),

    CONSTRAINT "Chiamata_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Intervento" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "inizio" TEXT,
    "minuti" INTEGER NOT NULL,
    "modo" "Modo" NOT NULL DEFAULT 'ONSITE',
    "tipo" "TipoIntervento" NOT NULL DEFAULT 'STANDARD',
    "progettoId" TEXT,
    "sedeId" TEXT,
    "categoriaId" TEXT,
    "chiamataId" TEXT,
    "attivitaSvolta" TEXT NOT NULL DEFAULT '',
    "ordine" INTEGER NOT NULL DEFAULT 0,
    "stato" "StatoRapportino" NOT NULL DEFAULT 'DA_INVIARE',
    "inviatoA" TEXT,
    "inviatoIl" TIMESTAMP(3),
    "firma" JSONB,
    "firmatario" TEXT,
    "firmatoIl" TIMESTAMP(3),
    "chiusoIl" TIMESTAMP(3),
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Intervento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attivita" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fonte" "Fonte" NOT NULL,
    "externalId" TEXT NOT NULL,
    "inizio" TIMESTAMP(3) NOT NULL,
    "fine" TIMESTAMP(3),
    "titolo" TEXT NOT NULL,
    "controparte" TEXT,
    "anteprima" TEXT,
    "clienteId" TEXT,
    "interventoId" TEXT,
    "ignorata" BOOLEAN NOT NULL DEFAULT false,
    "raccoltaIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attivita_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncStato" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "ultimoSync" TIMESTAMP(3),
    "errore" TEXT,

    CONSTRAINT "SyncStato_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_nome_key" ON "Cliente"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Sede_clienteId_nome_key" ON "Sede"("clienteId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "Progetto_clienteId_nome_key" ON "Progetto"("clienteId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_nome_key" ON "Categoria"("nome");

-- CreateIndex
CREATE INDEX "Intervento_userId_data_idx" ON "Intervento"("userId", "data");

-- CreateIndex
CREATE INDEX "Intervento_clienteId_data_idx" ON "Intervento"("clienteId", "data");

-- CreateIndex
CREATE INDEX "Attivita_userId_inizio_idx" ON "Attivita"("userId", "inizio");

-- CreateIndex
CREATE UNIQUE INDEX "Attivita_userId_fonte_externalId_key" ON "Attivita"("userId", "fonte", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "SyncStato_userId_fonte_key" ON "SyncStato"("userId", "fonte");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sede" ADD CONSTRAINT "Sede_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Progetto" ADD CONSTRAINT "Progetto_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chiamata" ADD CONSTRAINT "Chiamata_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chiamata" ADD CONSTRAINT "Chiamata_assegnatoAId_fkey" FOREIGN KEY ("assegnatoAId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervento" ADD CONSTRAINT "Intervento_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervento" ADD CONSTRAINT "Intervento_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervento" ADD CONSTRAINT "Intervento_progettoId_fkey" FOREIGN KEY ("progettoId") REFERENCES "Progetto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervento" ADD CONSTRAINT "Intervento_sedeId_fkey" FOREIGN KEY ("sedeId") REFERENCES "Sede"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervento" ADD CONSTRAINT "Intervento_categoriaId_fkey" FOREIGN KEY ("categoriaId") REFERENCES "Categoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intervento" ADD CONSTRAINT "Intervento_chiamataId_fkey" FOREIGN KEY ("chiamataId") REFERENCES "Chiamata"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attivita" ADD CONSTRAINT "Attivita_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attivita" ADD CONSTRAINT "Attivita_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attivita" ADD CONSTRAINT "Attivita_interventoId_fkey" FOREIGN KEY ("interventoId") REFERENCES "Intervento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncStato" ADD CONSTRAINT "SyncStato_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
