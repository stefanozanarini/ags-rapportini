import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { durata, todayKey } from "@/lib/date";
import { filtroMese, includeLista } from "@/lib/interventi";
import RigaIntervento from "@/components/RigaIntervento";

export default async function Storico({ searchParams }: { searchParams: Promise<{ mese?: string; cliente?: string; q?: string; tecnico?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const mese = sp.mese ?? todayKey().slice(0, 7);
  // Di default i propri interventi; "tutti" = tutti i tecnici
  const tecnico = sp.tecnico ?? user.id;

  const [righe, clienti, tecnici] = await Promise.all([
    prisma.intervento.findMany({
      where: {
        ...(tecnico === "tutti" ? {} : { userId: tecnico }),
        ...filtroMese(mese),
        ...(sp.cliente ? { clienteId: sp.cliente } : {}),
        ...(sp.q ? { attivitaSvolta: { contains: sp.q, mode: "insensitive" as const } } : {}),
      },
      include: includeLista,
      orderBy: [{ data: "desc" }, { ordine: "asc" }],
      take: 500,
    }),
    prisma.cliente.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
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
        <select className="in" name="tecnico" defaultValue={tecnico} style={{ width: "auto", maxWidth: 220 }} aria-label="Tecnico">
          <option value="tutti">Tutti i tecnici</option>
          {tecnici.map((t) => <option key={t.id} value={t.id}>{t.name ?? t.email}{t.id === user.id ? " (io)" : ""}</option>)}
        </select>
        <input className="in" name="q" defaultValue={sp.q ?? ""} placeholder="Cerca nell'attività" style={{ flex: 1, minWidth: 160 }} />
        <button className="btn pri">Filtra</button>
      </form>
      <p className="totale">{righe.length} interventi · <b>{durata(tot)}</b></p>
      <div className="tbl">{righe.map((r) => <RigaIntervento key={r.id} r={r} tecnico={tecnico !== user.id} mio={r.userId === user.id} />)}</div>
    </>
  );
}
