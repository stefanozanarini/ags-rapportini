"use server";
import { revalidatePath } from "next/cache";
import type { Modo, Prisma, TipoIntervento } from "@prisma/client";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { dbDate, isDayKey, isHHMM } from "@/lib/date";

export type ItemInput = {
  id?: string;
  cliente: string;
  inizio: string;
  minuti: number;
  modo: Modo;
  tipo: TipoIntervento;
  progetto: string;
  sede: string;
  categoria: string;
  attivitaSvolta: string;
  attivitaIds: string[];
};

type Esito = { ok: false; errore: string };

function valida(it: ItemInput): string | null {
  if (!it.cliente.trim()) return "indica il cliente";
  if (!(it.minuti > 0 && it.minuti <= 24 * 60)) return "durata non valida";
  if (it.inizio && !isHHMM(it.inizio)) return "ora di inizio non valida";
  if (it.tipo === "PROGETTO" && !it.progetto.trim()) return "indica il progetto";
  return null;
}

/** Nomi dei clienti in `items` che non sono in anagrafica (i clienti li crea solo un amministratore). */
async function clientiSconosciuti(items: ItemInput[]) {
  const nomi = [...new Set(items.map((it) => it.cliente.trim()).filter(Boolean))];
  const noti = await prisma.cliente.findMany({ where: { nome: { in: nomi } }, select: { nome: true } });
  return nomi.filter((n) => !noti.some((c) => c.nome === n));
}

/** Prima categoria indicata che non è tra quelle del cliente (le definisce l'amministratore in Clienti). */
async function categoriaSconosciuta(items: ItemInput[]) {
  for (const it of items.filter((x) => x.categoria.trim())) {
    const c = await prisma.categoria.findFirst({ where: { nome: it.categoria.trim(), cliente: { nome: it.cliente.trim() } } });
    if (!c) return `la categoria "${it.categoria.trim()}" non è prevista per ${it.cliente.trim()}`;
  }
  return null;
}

/** Crea o aggiorna un intervento (solo se ancora da inviare) e collega i suggerimenti usati. */
async function scrivi(tx: Prisma.TransactionClient, userId: string, data: Date, it: ItemInput, ordine: number, esiste: boolean) {
  const cliente = await tx.cliente.findUniqueOrThrow({ where: { nome: it.cliente.trim() } });
  const sede = it.sede.trim()
    ? await tx.sede.upsert({
        where: { clienteId_nome: { clienteId: cliente.id, nome: it.sede.trim() } },
        update: {},
        create: { clienteId: cliente.id, nome: it.sede.trim() },
      })
    : null;
  const progetto = it.tipo === "PROGETTO"
    ? await tx.progetto.upsert({
        where: { clienteId_nome: { clienteId: cliente.id, nome: it.progetto.trim() } },
        update: {},
        create: { clienteId: cliente.id, nome: it.progetto.trim() },
      })
    : null;
  const categoria = it.categoria.trim()
    ? await tx.categoria.findUniqueOrThrow({ where: { clienteId_nome: { clienteId: cliente.id, nome: it.categoria.trim() } } })
    : null;

  const campi = {
    clienteId: cliente.id,
    inizio: it.inizio || null,
    minuti: Math.round(it.minuti),
    modo: it.modo === "REMOTO" ? "REMOTO" : "ONSITE",
    tipo: it.tipo === "PROGETTO" ? "PROGETTO" : "STANDARD",
    progettoId: progetto?.id ?? null,
    sedeId: sede?.id ?? null,
    categoriaId: categoria?.id ?? null,
    attivitaSvolta: it.attivitaSvolta.trim(),
    ordine,
  } as const;

  const salvato = esiste && it.id
    ? await tx.intervento.update({ where: { id: it.id }, data: campi })
    : await tx.intervento.create({ data: { ...campi, userId, data } });

  if (it.attivitaIds.length) {
    await tx.attivita.updateMany({
      where: { id: { in: it.attivitaIds }, userId },
      data: { interventoId: salvato.id, ignorata: false },
    });
  }
  return salvato.id;
}

/** Salva tutta la giornata; restituisce gli id allineati a `items` (null per le schede vuote, scartate). */
export async function salvaGiornata(giorno: string, items: ItemInput[]): Promise<{ ok: true; ids: (string | null)[] } | Esito> {
  const user = await requireUser();
  if (!isDayKey(giorno)) return { ok: false, errore: "Data non valida" };

  // Le schede lasciate completamente vuote si ignorano; quelle compilate senza cliente danno errore
  const righe = items.filter((it) => it.cliente.trim() || it.attivitaSvolta.trim());
  for (const [i, it] of righe.entries()) {
    const e = valida(it);
    if (e) return { ok: false, errore: `Intervento ${i + 1}: ${e}` };
  }
  const ignoti = await clientiSconosciuti(righe);
  if (ignoti.length) return { ok: false, errore: `Cliente non in elenco: ${ignoti.join(", ")}` };
  const cat = await categoriaSconosciuta(righe);
  if (cat) return { ok: false, errore: cat[0].toUpperCase() + cat.slice(1) };

  const data = dbDate(giorno);
  const salvati = await prisma.$transaction(async (tx) => {
    const esistenti = await tx.intervento.findMany({ where: { userId: user.id, data } });
    const bloccati = new Set(esistenti.filter((e) => e.stato !== "DA_INVIARE").map((e) => e.id));
    const tenuti = new Set(righe.map((r) => r.id).filter(Boolean));

    // Rimuove gli interventi tolti dalla giornata (solo quelli non ancora inviati/chiusi)
    await tx.intervento.deleteMany({
      where: { userId: user.id, data, stato: "DA_INVIARE", id: { notIn: [...tenuti] as string[] } },
    });

    const ids = new Map<ItemInput, string>();
    for (const [ordine, it] of righe.entries()) {
      if (it.id && bloccati.has(it.id)) {
        await tx.intervento.update({ where: { id: it.id }, data: { ordine } });
        ids.set(it, it.id);
        continue;
      }
      ids.set(it, await scrivi(tx, user.id, data, it, ordine, esistenti.some((e) => e.id === it.id)));
    }
    return ids;
  });

  revalidatePath("/giornata");
  return { ok: true, ids: items.map((it) => salvati.get(it) ?? null) };
}

/** Salva un solo intervento della giornata senza toccare gli altri. */
export async function salvaIntervento(giorno: string, it: ItemInput, ordine: number): Promise<{ ok: true; id: string } | Esito> {
  const user = await requireUser();
  if (!isDayKey(giorno)) return { ok: false, errore: "Data non valida" };
  const e = valida(it);
  if (e) return { ok: false, errore: e[0].toUpperCase() + e.slice(1) };
  if ((await clientiSconosciuti([it])).length) return { ok: false, errore: "Cliente non in elenco" };
  const cat = await categoriaSconosciuta([it]);
  if (cat) return { ok: false, errore: cat[0].toUpperCase() + cat.slice(1) };

  const data = dbDate(giorno);
  const esito = await prisma.$transaction(async (tx) => {
    const esistente = it.id ? await tx.intervento.findFirst({ where: { id: it.id, userId: user.id, data } }) : null;
    if (esistente && esistente.stato !== "DA_INVIARE") return null;
    return scrivi(tx, user.id, data, it, ordine, !!esistente);
  });
  if (!esito) return { ok: false, errore: "Il rapportino è già stato inviato: intervento non modificabile" };

  revalidatePath("/giornata");
  return { ok: true, id: esito };
}

/** Elimina un intervento salvato, se non ancora inviato. */
export async function eliminaIntervento(id: string): Promise<{ ok: true } | Esito> {
  const user = await requireUser();
  const r = await prisma.intervento.deleteMany({ where: { id, userId: user.id, stato: "DA_INVIARE" } });
  if (!r.count) return { ok: false, errore: "Intervento non trovato o già inviato" };
  revalidatePath("/giornata");
  return { ok: true };
}

export async function ignoraAttivita(id: string, ignorata: boolean) {
  const user = await requireUser();
  await prisma.attivita.updateMany({ where: { id, userId: user.id }, data: { ignorata } });
  revalidatePath("/giornata");
}
