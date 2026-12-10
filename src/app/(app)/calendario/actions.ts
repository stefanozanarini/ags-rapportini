"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { dbDate, isDayKey, isHHMM } from "@/lib/date";

/** Sposta (trascinamento) o ridimensiona un proprio intervento non ancora inviato. */
export async function spostaIntervento(id: string, giorno: string, inizio: string | null, minuti: number) {
  const user = await requireUser();
  if (!isDayKey(giorno) || (inizio !== null && !isHHMM(inizio)) || !(minuti > 0 && minuti <= 24 * 60)) {
    return { ok: false as const, errore: "Dati non validi" };
  }
  const r = await prisma.intervento.updateMany({
    where: { id, userId: user.id, stato: "DA_INVIARE" },
    data: { data: dbDate(giorno), inizio, minuti: Math.round(minuti) },
  });
  if (!r.count) return { ok: false as const, errore: "Puoi spostare solo i tuoi interventi non ancora inviati" };
  revalidatePath("/giornata");
  return { ok: true as const };
}

/**
 * Incolla un intervento copiato: ne crea uno identico (cliente, durata, modalità, attività…)
 * per l'utente corrente nel giorno e all'ora indicati; `inizio` null = stesso orario dell'originale.
 * Si può copiare anche un intervento di un collega: la copia è comunque propria e da inviare.
 */
export async function incollaIntervento(id: string, giorno: string, inizio: string | null) {
  const user = await requireUser();
  if (!isDayKey(giorno) || (inizio !== null && !isHHMM(inizio))) return { ok: false as const, errore: "Dati non validi" };
  const o = await prisma.intervento.findUnique({ where: { id } });
  if (!o) return { ok: false as const, errore: "L'intervento copiato non esiste più" };

  const data = dbDate(giorno);
  const ultimo = await prisma.intervento.aggregate({ where: { userId: user.id, data }, _max: { ordine: true } });
  await prisma.intervento.create({
    data: {
      userId: user.id,
      data,
      inizio: inizio ?? o.inizio,
      minuti: o.minuti,
      clienteId: o.clienteId,
      modo: o.modo,
      tipo: o.tipo,
      progettoId: o.progettoId,
      sedeId: o.sedeId,
      categoriaId: o.categoriaId,
      attivitaSvolta: o.attivitaSvolta,
      ordine: (ultimo._max.ordine ?? -1) + 1,
    },
  });
  revalidatePath("/giornata");
  return { ok: true as const };
}

export type PromemoriaInput = { id?: string; giorno: string; inizio: string | null; minuti: number; titolo: string; note: string };

/** Crea o aggiorna un proprio promemoria (visibile a tutti, non conta come intervento). */
export async function salvaPromemoria(p: PromemoriaInput) {
  const user = await requireUser();
  const titolo = p.titolo.trim();
  if (!titolo) return { ok: false as const, errore: "Scrivi il titolo del promemoria" };
  if (!isDayKey(p.giorno) || (p.inizio !== null && !isHHMM(p.inizio)) || !(p.minuti > 0 && p.minuti <= 24 * 60)) {
    return { ok: false as const, errore: "Dati non validi" };
  }
  const dati = { data: dbDate(p.giorno), inizio: p.inizio, minuti: Math.round(p.minuti), titolo, note: p.note.trim() };
  if (p.id) {
    const r = await prisma.promemoria.updateMany({ where: { id: p.id, userId: user.id }, data: dati });
    if (!r.count) return { ok: false as const, errore: "Promemoria non trovato" };
  } else {
    await prisma.promemoria.create({ data: { ...dati, userId: user.id } });
  }
  return { ok: true as const };
}

export async function eliminaPromemoria(id: string) {
  const user = await requireUser();
  await prisma.promemoria.deleteMany({ where: { id, userId: user.id } });
  return { ok: true as const };
}

/** Trascinamento/ridimensionamento di un promemoria nel calendario. */
export async function spostaPromemoria(id: string, giorno: string, inizio: string | null, minuti: number) {
  const user = await requireUser();
  if (!isDayKey(giorno) || (inizio !== null && !isHHMM(inizio)) || !(minuti > 0 && minuti <= 24 * 60)) {
    return { ok: false as const, errore: "Dati non validi" };
  }
  const r = await prisma.promemoria.updateMany({
    where: { id, userId: user.id },
    data: { data: dbDate(giorno), inizio, minuti: Math.round(minuti) },
  });
  if (!r.count) return { ok: false as const, errore: "Promemoria non trovato" };
  return { ok: true as const };
}
