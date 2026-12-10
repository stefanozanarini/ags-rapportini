import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { durata, todayKey } from "@/lib/date";
import { filtroMese, includeLista } from "@/lib/interventi";
import RigaIntervento from "@/components/RigaIntervento";

export default async function Storico({ searchParams }: { searchParams: Promise<{ mese?: string; cliente?: string; q?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const mese = sp.mese ?? todayKey().slice(0, 7);
  const admin = user.ruolo === "ADMIN";

  const [righe, clienti] = await Promise.all([
    prisma.intervento.findMany({
      where: {
        ...(admin ? {} : { userId: user.id }),
        ...filtroMese(mese),
        ...(sp.cliente ? { clienteId: sp.cliente } : {}),
        ...(sp.q ? { attivitaSvolta: { contains: sp.q, mode: "insensitive" as const } } : {}),
      },
      include: includeLista,
      orderBy: [{ data: "desc" }, { ordine: "asc" }],
      take: 500,
    }),
    prisma.cliente.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  const tot = righe.reduce((s, r) => s + r.minuti, 0);

  return (
    <>
      <h2 className="h2">Storico interventi</h2>
      <form className="row" style={{ marginBottom: 12 }}>
        <input className="in" type="month" name="mese" defaultValue={mese} style={{ width: "auto" }} aria-label="Mese" />
        <select className="in" name="cliente" defaultValue={sp.cliente ?? ""} style={{ width: "auto", maxWidth: 260 }} aria-label="Cliente">
          <option value="">Tutti i clienti</option>
          {clienti.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <input className="in" name="q" defaultValue={sp.q ?? ""} placeholder="Cerca nell'attività" style={{ flex: 1, minWidth: 160 }} />
        <button className="btn pri">Filtra</button>
      </form>
      <p className="totale">{righe.length} interventi · <b>{durata(tot)}</b></p>
      <div className="tbl">{righe.map((r) => <RigaIntervento key={r.id} r={r} tecnico={admin} />)}</div>
    </>
  );
}
