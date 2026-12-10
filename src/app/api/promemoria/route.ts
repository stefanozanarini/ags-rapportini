import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { dbDate, fromDbDate, isDayKey } from "@/lib/date";

/** Promemoria in un intervallo di giorni (di tutti o di un tecnico): visibili a tutti, modificabili dall'autore. */
export async function GET(req: NextRequest) {
  const s = await auth();
  if (!s?.user?.id) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const start = q.get("start")?.slice(0, 10), end = q.get("end")?.slice(0, 10);
  if (!isDayKey(start) || !isDayKey(end)) return NextResponse.json({ errore: "Intervallo non valido" }, { status: 400 });

  const righe = await prisma.promemoria.findMany({
    where: { userId: q.get("tecnico") || undefined, data: { gte: dbDate(start), lt: dbDate(end) } },
    include: { user: { select: { name: true, email: true, colore: true } } },
    orderBy: [{ data: "asc" }, { inizio: "asc" }],
  });
  return NextResponse.json(righe.map((p) => ({
    id: p.id, giorno: fromDbDate(p.data), inizio: p.inizio, minuti: p.minuti, titolo: p.titolo, note: p.note,
    autore: p.user.name ?? p.user.email, colore: p.user.colore, mio: p.userId === s.user.id,
  })));
}
