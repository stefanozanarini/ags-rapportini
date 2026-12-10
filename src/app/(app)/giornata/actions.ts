"use server";
import { revalidatePath } from "next/cache";
import type { Modo, TipoIntervento } from "@prisma/client";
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

type Esito = { ok: true } | { ok: false; errore: string };

export async function salvaGiornata(giorno: string, items: ItemInput[]): Promise<Esito> {
  const user = await requireUser();
  if (!isDayKey(giorno)) return { ok: false, errore: "Data non valida" };

  const righe = items.filter((it) => it.cliente.trim());
  for (const [i, it] of righe.entries()) {
    if (!(it.minuti > 0 && it.minuti <= 24 * 60)) return { ok: false, errore: `Intervento ${i + 1}: durata non valida` };
    if (it.inizio && !isHHMM(it.inizio)) return { ok: false, errore: `Intervento ${i + 1}: ora di inizio non valida` };
    if (it.tipo === "PROGETTO" && !it.progetto.trim()) return { ok: false, errore: `Intervento ${i + 1}: indica il progetto` };
  }

  const data = dbDate(giorno);
  await prisma.$transaction(async (tx) => {
    const esistenti = await tx.intervento.findMany({ where: { userId: user.id, data } });
    const bloccati = new Set(esistenti.filter((e) => e.stato !== "DA_INVIARE").map((e) => e.id));
    const tenuti = new Set(righe.map((r) => r.id).filter(Boolean));

    // Rimuove gli interventi tolti dalla giornata (solo quelli non ancora inviati/chiusi)
    await tx.intervento.deleteMany({
      where: { userId: user.id, data, stato: "DA_INVIARE", id: { notIn: [...tenuti] as string[] } },
    });

    for (const [ordine, it] of righe.entries()) {
      if (it.id && bloccati.has(it.id)) {
        await tx.intervento.update({ where: { id: it.id }, data: { ordine } });
        continue;
      }
      const nomeCliente = it.cliente.trim();
      const cliente = await tx.cliente.upsert({ where: { nome: nomeCliente }, update: {}, create: { nome: nomeCliente } });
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
        ? await tx.categoria.upsert({ where: { nome: it.categoria.trim() }, update: {}, create: { nome: it.categoria.trim() } })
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

      const salvato = it.id && esistenti.some((e) => e.id === it.id)
        ? await tx.intervento.update({ where: { id: it.id }, data: campi })
        : await tx.intervento.create({ data: { ...campi, userId: user.id, data } });

      if (it.attivitaIds.length) {
        await tx.attivita.updateMany({
          where: { id: { in: it.attivitaIds }, userId: user.id },
          data: { interventoId: salvato.id, ignorata: false },
        });
      }
    }
  });

  revalidatePath("/giornata");
  return { ok: true };
}

export async function ignoraAttivita(id: string, ignorata: boolean) {
  const user = await requireUser();
  await prisma.attivita.updateMany({ where: { id, userId: user.id }, data: { ignorata } });
  revalidatePath("/giornata");
}
