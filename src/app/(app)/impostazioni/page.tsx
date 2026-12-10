import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { salvaCategorie, salvaCliente, salvaNome } from "./actions";

export default async function Impostazioni() {
  const user = await requireUser();
  const [me, clienti, categorie, sync] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    prisma.cliente.findMany({ include: { sedi: true, progetti: true }, orderBy: { nome: "asc" } }),
    prisma.categoria.findMany({ orderBy: { nome: "asc" } }),
    prisma.syncStato.findMany({ where: { userId: user.id } }),
  ]);
  const m365 = sync.find((s) => s.fonte === "m365");

  return (
    <div className="narrow" style={{ display: "grid", gap: 16 }}>
      <h2 className="h2">Impostazioni</h2>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Il tuo nome sui rapportini</h3>
        <form action={salvaNome} className="row">
          <input className="in" name="nome" defaultValue={me.nomeRapportini ?? me.name ?? ""} style={{ flex: 1 }} />
          <button className="btn pri">Salva</button>
        </form>
        <p className="small mut">
          Microsoft 365: {m365?.ultimoSync ? `ultima sincronizzazione ${m365.ultimoSync.toLocaleString("it-IT")}` : "non ancora sincronizzato"}
          {m365?.errore && <span className="err"> · {m365.errore}</span>}
        </p>
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Clienti</h3>
        <p className="small mut">I domini email e i telefoni servono a riconoscere il cliente nei suggerimenti (mail, appuntamenti, chiamate). Valori multipli separati da virgola.</p>
        <div style={{ display: "grid", gap: 12 }}>
          {[...clienti, null].map((c) => (
            <form key={c?.id ?? "nuovo"} action={salvaCliente} className="card" style={{ display: "grid", gap: 8, background: c ? undefined : "var(--tint)" }}>
              <input type="hidden" name="id" value={c?.id ?? ""} />
              <div className="grid2">
                <label className="f">Nome<input className="in" name="nome" defaultValue={c?.nome} required placeholder={c ? "" : "Nuovo cliente"} /></label>
                <label className="f">Email rapportini<input className="in" name="email" type="email" defaultValue={c?.emailRapportini ?? ""} /></label>
                <label className="f">Domini email<input className="in" name="domini" defaultValue={c?.domini.join(", ")} placeholder="acme.it" /></label>
                <label className="f">Telefoni<input className="in" name="telefoni" defaultValue={c?.telefoni.join(", ")} /></label>
                <label className="f">Sedi<input className="in" name="sedi" defaultValue={c?.sedi.map((s) => s.nome).join(", ")} /></label>
                <label className="f">Progetti<input className="in" name="progetti" defaultValue={c?.progetti.map((p) => p.nome).join(", ")} /></label>
              </div>
              <div><button className="btn sm pri">{c ? "Salva" : "Aggiungi cliente"}</button></div>
            </form>
          ))}
        </div>
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Categorie</h3>
        <form action={salvaCategorie} style={{ display: "grid", gap: 8 }}>
          <textarea className="in" name="categorie" defaultValue={categorie.map((c) => c.nome).join(", ")} />
          <div><button className="btn pri">Salva categorie</button></div>
        </form>
      </section>
    </div>
  );
}
