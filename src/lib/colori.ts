import type { Prisma, PrismaClient } from "@prisma/client";

/** Colori personali dei tecnici nel calendario: tutti leggibili con testo bianco e diversi dall'ambra dei promemoria. */
export const COLORI_TECNICI = [
  ["#1d3fb5", "Blu"],
  ["#2f7d32", "Verde"],
  ["#b3261e", "Rosso"],
  ["#7b1fa2", "Viola"],
  ["#00838f", "Ottanio"],
  ["#c2410c", "Arancio"],
  ["#5d4037", "Marrone"],
  ["#ad1457", "Fucsia"],
  ["#3949ab", "Indaco"],
  ["#558b2f", "Oliva"],
  ["#455a64", "Grigio ardesia"],
  ["#0277bd", "Azzurro"],
] as const;

export const isColoreTecnico = (c: unknown): c is string =>
  typeof c === "string" && COLORI_TECNICI.some(([hex]) => hex === c);

/**
 * Dà il primo colore libero ai tecnici che non l'hanno ancora scelto.
 * Se i colori finiscono, i tecnici restanti restano senza (il calendario usa il grigio).
 */
export async function assegnaColori(db: PrismaClient | Prisma.TransactionClient) {
  const utenti = await db.user.findMany({ select: { id: true, colore: true }, orderBy: { creatoIl: "asc" } });
  const usati = new Set(utenti.map((u) => u.colore).filter(Boolean));
  for (const u of utenti.filter((x) => !x.colore)) {
    const libero = COLORI_TECNICI.find(([hex]) => !usati.has(hex))?.[0];
    if (!libero) break;
    // updateMany con colore null: se nel frattempo l'ha scelto da sé non lo sovrascrive
    const r = await db.user.updateMany({ where: { id: u.id, colore: null }, data: { colore: libero } }).catch(() => ({ count: 0 }));
    if (r.count) usati.add(libero);
  }
}
