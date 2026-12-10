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

  // Tutti vedono gli interventi di tutti (tecnico vuoto) o di un tecnico; si modificano solo i propri
  const userId = q.get("tecnico") || undefined;

  const righe = await prisma.intervento.findMany({
    where: { userId, data: { gte: dbDate(start), lt: dbDate(end) } },
    include: { cliente: true, user: { select: { name: true, email: true, colore: true } }, progetto: true, sede: true, categoria: true },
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
      colore: r.user.colore,
      modo: r.modo,
      tipo: r.tipo,
      categoria: r.categoria?.nome ?? null,
      progetto: r.progetto?.nome ?? null,
      sede: r.sede?.nome ?? null,
      attivita: r.attivitaSvolta,
      stato: r.stato,
      mio: r.userId === s.user.id,
    })),
  );
}
