import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { dbDate, fromDbDate, isDayKey } from "@/lib/date";

/** Interventi in un intervallo di giorni, per la vista calendario. */
export async function GET(req: NextRequest) {
  const s = await auth();
  if (!s?.user?.id) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const start = q.get("start")?.slice(0, 10), end = q.get("end")?.slice(0, 10);
  if (!isDayKey(start) || !isDayKey(end)) return NextResponse.json({ errore: "Intervallo non valido" }, { status: 400 });

  // Gli admin possono vedere tutti i tecnici o uno specifico
  const tecnico = q.get("tecnico");
  const userId = s.user.ruolo === "ADMIN" ? (tecnico || undefined) : s.user.id;

  const righe = await prisma.intervento.findMany({
    where: { userId, data: { gte: dbDate(start), lt: dbDate(end) } },
    include: { cliente: true, user: { select: { name: true, email: true } }, progetto: true, sede: true },
    orderBy: [{ data: "asc" }, { ordine: "asc" }],
  });

  return NextResponse.json(
    righe.map((r) => ({
      id: r.id,
      giorno: fromDbDate(r.data),
      inizio: r.inizio,
      minuti: r.minuti,
      cliente: r.cliente.nome,
      tecnico: r.user.name ?? r.user.email,
      modo: r.modo,
      progetto: r.progetto?.nome ?? null,
      sede: r.sede?.nome ?? null,
      attivita: r.attivitaSvolta,
      stato: r.stato,
    })),
  );
}
