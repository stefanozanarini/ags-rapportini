import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { dbDate, hhmm, isDayKey, isHHMM, localDayRange, todayKey } from "@/lib/date";
import GiornataEditor, { type Suggerimento, type Item } from "./GiornataEditor";

export default async function Giornata({ searchParams }: { searchParams: Promise<{ d?: string; nuovo?: string; min?: string; iv?: string }> }) {
  const user = await requireUser();
  const { d, nuovo, min, iv } = await searchParams;
  const minuti = Number(min);
  const giorno = isDayKey(d) ? d : todayKey();
  const [da, a] = localDayRange(giorno);

  const [interventi, attivita, clienti, sync] = await Promise.all([
    prisma.intervento.findMany({
      where: { userId: user.id, data: dbDate(giorno) },
      include: { cliente: true, sede: true, progetto: true, categoria: true, attivita: { select: { id: true } } },
      orderBy: [{ ordine: "asc" }, { creatoIl: "asc" }],
    }),
    prisma.attivita.findMany({
      where: { userId: user.id, inizio: { gte: da, lt: a } },
      include: { cliente: true },
      orderBy: { inizio: "asc" },
    }),
    prisma.cliente.findMany({ where: { attivo: true }, include: { sedi: true, progetti: true, categorie: { orderBy: { nome: "asc" } } }, orderBy: { nome: "asc" } }),
    prisma.syncStato.findMany({ where: { userId: user.id } }),
  ]);

  const items: Item[] = interventi.map((i) => ({
    key: i.id,
    id: i.id,
    cliente: i.cliente.nome,
    inizio: i.inizio ?? "",
    minuti: i.minuti,
    modo: i.modo,
    tipo: i.tipo,
    progetto: i.progetto?.nome ?? "",
    sede: i.sede?.nome ?? "",
    categoria: i.categoria?.nome ?? "",
    attivitaSvolta: i.attivitaSvolta,
    attivitaIds: i.attivita.map((x) => x.id),
    stato: i.stato,
    tuttoGiorno: !i.inizio,
  }));

  const suggerimenti: Suggerimento[] = attivita.map((x) => ({
    id: x.id,
    fonte: x.fonte,
    ora: hhmm(x.inizio),
    oraFine: x.fine ? hhmm(x.fine) : null,
    minuti: x.fine ? Math.max(15, Math.round((x.fine.getTime() - x.inizio.getTime()) / 60_000)) : null,
    titolo: x.titolo,
    controparte: x.controparte,
    anteprima: x.anteprima,
    cliente: x.cliente?.nome ?? null,
    usato: !!x.interventoId,
    ignorata: x.ignorata,
  }));

  const ultimoSync = sync.map((s) => s.ultimoSync).filter(Boolean).sort().at(-1);
  const erroreSync = sync.find((s) => s.errore)?.errore ?? null;

  return (
    <GiornataEditor
      key={giorno}
      giorno={giorno}
      iniziali={items}
      suggerimenti={suggerimenti}
      clienti={clienti.map((c) => ({
        nome: c.nome, sedi: c.sedi.map((s) => s.nome), progetti: c.progetti.map((p) => p.nome), categorie: c.categorie.map((x) => x.nome),
      }))}
      ultimoSync={ultimoSync ? ultimoSync.toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : null}
      erroreSync={erroreSync}
      admin={user.ruolo === "ADMIN"}
      evidenzia={iv}
      nuovo={nuovo === undefined ? undefined : isHHMM(nuovo) ? nuovo : ""}
      nuovoMinuti={Number.isInteger(minuti) && minuti > 0 && minuti <= 24 * 60 ? minuti : undefined}
    />
  );
}
