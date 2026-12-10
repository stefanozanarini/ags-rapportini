import { prisma } from "./db";
import { dbDate, isDayKey, todayKey } from "./date";
import { includeLista } from "./interventi";

/** Periodo del report: di default dal primo del mese a oggi. */
export function periodo(da?: string, a?: string): [string, string] {
  const oggi = todayKey();
  const inizio = isDayKey(da) ? da : `${oggi.slice(0, 8)}01`;
  const fine = isDayKey(a) ? a : oggi;
  return inizio <= fine ? [inizio, fine] : [fine, inizio];
}

/** Tutti gli interventi di un cliente nel periodo, di qualsiasi tecnico. */
export function interventiCliente(clienteId: string, da: string, a: string) {
  return prisma.intervento.findMany({
    where: { clienteId, data: { gte: dbDate(da), lte: dbDate(a) } },
    include: includeLista,
    orderBy: [{ data: "asc" }, { inizio: "asc" }, { ordine: "asc" }],
  });
}
