import { requireAdmin } from "@/auth";
import { prisma } from "@/lib/db";
import { salvaCliente } from "./actions";

export default async function Clienti({ searchParams }: { searchParams: Promise<{ ok?: string; errore?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const clienti = await prisma.cliente.findMany({
    where: sp.q ? { nome: { contains: sp.q, mode: "insensitive" } } : {},
    include: { sedi: true, progetti: true, categorie: { orderBy: { nome: "asc" } }, _count: { select: { interventi: true } } },
    orderBy: [{ attivo: "desc" }, { nome: "asc" }],
  });

  return (
    <div className="narrow" style={{ display: "grid", gap: 16 }}>
      <h2 className="h2">Clienti</h2>
      {sp.ok && <p className="tag ok" role="status" style={{ justifySelf: "start" }}>{sp.ok}</p>}
      {sp.errore && <p className="err" role="alert">{sp.errore}</p>}

      <section className="card" style={{ background: "var(--tint)" }}>
        <h3 style={{ marginTop: 0 }}>＋ Nuovo cliente</h3>
        <FormCliente />
      </section>

      <form className="row">
        <input className="in" name="q" defaultValue={sp.q ?? ""} placeholder="Cerca cliente" style={{ flex: 1 }} aria-label="Cerca cliente" />
        <button className="btn">Cerca</button>
      </form>
      <p className="small mut" style={{ margin: 0 }}>
        I domini email e i telefoni servono a riconoscere il cliente nei suggerimenti (mail, appuntamenti, chiamate). Valori multipli separati da virgola.
        I clienti non attivi non compaiono più nell&apos;elenco della giornata. Le categorie compaiono come menu a tendina negli interventi di quel cliente;
        una sede, un progetto o una categoria già usati da interventi non vengono eliminati anche se tolti dall&apos;elenco.
      </p>
      {clienti.map((c) => (
        <details key={c.id} id={`c-${c.id}`} className="card">
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>
            {c.nome} <span className="small mut">· {c._count.interventi} interventi</span>
            {!c.attivo && <> <span className="tag">non attivo</span></>}
          </summary>
          <div style={{ marginTop: 10 }}><FormCliente c={c} /></div>
        </details>
      ))}
    </div>
  );
}

type C = {
  id: string; nome: string; emailRapportini: string | null; domini: string[]; telefoni: string[]; attivo: boolean;
  sedi: { nome: string }[]; progetti: { nome: string }[]; categorie: { nome: string }[];
};

function FormCliente({ c }: { c?: C }) {
  return (
    <form action={salvaCliente} style={{ display: "grid", gap: 8 }}>
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <div className="grid2">
        <label className="f">Nome<input className="in" name="nome" defaultValue={c?.nome} required /></label>
        <label className="f">Email rapportini<input className="in" name="email" type="email" defaultValue={c?.emailRapportini ?? ""} /></label>
        <label className="f">Domini email<input className="in" name="domini" defaultValue={c?.domini.join(", ")} placeholder="acme.it" /></label>
        <label className="f">Telefoni<input className="in" name="telefoni" defaultValue={c?.telefoni.join(", ")} /></label>
        <label className="f">Sedi<input className="in" name="sedi" defaultValue={c?.sedi.map((s) => s.nome).join(", ")} placeholder="Milano, Bologna" /></label>
        <label className="f">Progetti<input className="in" name="progetti" defaultValue={c?.progetti.map((p) => p.nome).join(", ")} /></label>
      </div>
      <label className="f">Categorie degli interventi
        <input className="in" name="categorie" defaultValue={c?.categorie.map((x) => x.nome).join(", ")} placeholder="RETE, SERVER, POSTAZIONI, BACKUP" />
      </label>
      <div className="row">
        {c && <label className="row small"><input type="checkbox" name="attivo" defaultChecked={c.attivo} /> Attivo</label>}
        <button className="btn sm pri">{c ? "Salva" : "Aggiungi cliente"}</button>
      </div>
    </form>
  );
}
