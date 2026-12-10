import type { Prisma } from "@prisma/client";
import { dbDate } from "./date";

/** Filtro per mese "YYYY-MM" (vuoto = tutti). */
export function filtroMese(mese?: string): Prisma.InterventoWhereInput {
  if (!mese || !/^\d{4}-\d{2}$/.test(mese)) return {};
  const [y, m] = mese.split("-").map(Number);
  const fine = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { data: { gte: dbDate(`${mese}-01`), lt: dbDate(fine) } };
}

export const includeLista = {
  cliente: true,
  progetto: true,
  sede: true,
  categoria: true,
  user: { select: { name: true, email: true } },
} satisfies Prisma.InterventoInclude;
