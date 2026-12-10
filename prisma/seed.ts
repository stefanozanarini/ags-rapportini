// Dati di esempio per sviluppo: clienti, categorie e suggerimenti finti per oggi
// per l'utente indicato (default demo@agsmedia.it). Uso: npm run db:seed [email]
import { PrismaClient, type Fonte } from "@prisma/client";

const prisma = new PrismaClient();
const email = process.argv[2] ?? "demo@agsmedia.it";

async function main() {
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "Tecnico Demo", ruolo: "ADMIN" },
  });

  const clienti = [
    { nome: "Rossi Arredamenti", domini: ["rossiarredamenti.it"], sedi: ["Milano", "Monza"] },
    { nome: "Studio Bianchi", domini: ["studiobianchi.com"], sedi: ["Milano"] },
    { nome: "Verdi Logistica", domini: ["verdilog.it"], sedi: ["Lodi"], progetti: ["Migrazione Office 365"] },
  ];
  for (const c of clienti) {
    const cl = await prisma.cliente.upsert({
      where: { nome: c.nome },
      update: {},
      create: { nome: c.nome, domini: c.domini, emailRapportini: `it@${c.domini[0]}` },
    });
    await prisma.sede.createMany({ data: c.sedi.map((nome) => ({ clienteId: cl.id, nome })), skipDuplicates: true });
    await prisma.progetto.createMany({ data: (c.progetti ?? []).map((nome) => ({ clienteId: cl.id, nome })), skipDuplicates: true });
    await prisma.categoria.createMany({
      data: ["RETE", "SERVER", "POSTAZIONI", "STAMPANTI", "BACKUP", "SICUREZZA"].map((nome) => ({ clienteId: cl.id, nome })),
      skipDuplicates: true,
    });
  }

  const oggi = new Date();
  const alle = (h: number, m = 0) => new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate(), h, m);
  const finti: [Fonte, string, Date, Date | null, string, string][] = [
    ["CALENDARIO", "cal-1", alle(9), alle(11), "Sopralluogo rete nuovo ufficio", "mario@rossiarredamenti.it"],
    ["MAIL_RICEVUTA", "mail-1", alle(11, 40), null, "Stampante 2° piano non stampa", "segreteria@studiobianchi.com"],
    ["MAIL_INVIATA", "mail-2", alle(12, 5), null, "R: Stampante 2° piano non stampa", "segreteria@studiobianchi.com"],
    ["CALENDARIO", "cal-2", alle(14, 30), alle(16), "Migrazione caselle Verdi", "it@verdilog.it"],
    ["TELEFONATA", "tel-1", alle(16, 45), alle(17, 0), "Chiamata in arrivo", "+39 02 1234567"],
  ];
  const dom = new Map((await prisma.cliente.findMany()).flatMap((c) => c.domini.map((d) => [d, c.id])));
  for (const [fonte, externalId, inizio, fine, titolo, controparte] of finti) {
    await prisma.attivita.upsert({
      where: { userId_fonte_externalId: { userId: user.id, fonte, externalId: `${externalId}-${inizio.toDateString()}` } },
      update: {},
      create: {
        userId: user.id, fonte, externalId: `${externalId}-${inizio.toDateString()}`, inizio, fine, titolo, controparte,
        clienteId: dom.get(controparte.split("@")[1] ?? "") ?? null,
        anteprima: fonte.startsWith("MAIL") ? "Buongiorno, la stampante del secondo piano da stamattina non risponde…" : null,
      },
    });
  }
  console.log(`Seed completato per ${email}`);
}

main().finally(() => prisma.$disconnect());
