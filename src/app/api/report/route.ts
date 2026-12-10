import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { endTime, fromDbDate } from "@/lib/date";
import { interventiCliente, periodo } from "@/lib/report";

const cella = (v: string | number) => {
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Report cliente in CSV (separatore ";" per Excel in italiano). */
export async function GET(req: Request) {
  const s = await auth();
  if (!s?.user?.id) return new Response("Non autenticato", { status: 401 });
  const q = new URL(req.url).searchParams;
  const cliente = await prisma.cliente.findUnique({ where: { id: q.get("cliente") ?? "" } });
  if (!cliente) return new Response("Cliente non trovato", { status: 404 });
  const [da, a] = periodo(q.get("da") ?? undefined, q.get("a") ?? undefined);
  const righe = await interventiCliente(cliente.id, da, a);

  const testa = ["Data", "Inizio", "Fine", "Minuti", "Ore", "Tecnico", "Modalità", "Sede", "Tipo", "Progetto", "Categoria", "Attività svolta", "Stato"];
  const corpo = righe.map((r) => [
    fromDbDate(r.data), r.inizio ?? "", r.inizio ? endTime(r.inizio, r.minuti) : "", r.minuti,
    (r.minuti / 60).toFixed(2).replace(".", ","), r.user.name ?? r.user.email ?? "",
    r.modo === "REMOTO" ? "Remoto" : "Onsite", r.sede?.nome ?? "", r.tipo === "PROGETTO" ? "Progetto" : "Standard",
    r.progetto?.nome ?? "", r.categoria?.nome ?? "", r.attivitaSvolta, r.stato,
  ]);
  const testo = "﻿" + [testa, ...corpo].map((r) => r.map(cella).join(";")).join("\r\n");
  const nome = `report-${cliente.nome.replace(/[^\w-]+/g, "_")}-${da}-${a}.csv`;
  return new Response(testo, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}"` },
  });
}
