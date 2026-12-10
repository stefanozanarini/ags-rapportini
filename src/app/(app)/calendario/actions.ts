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
