import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { assegnaColori, COLORI_TECNICI } from "@/lib/colori";
import { salvaCategorie, salvaColore, salvaNome } from "./actions";

export default async function Impostazioni({ searchParams }: { searchParams: Promise<{ ok?: string; errore?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  await assegnaColori(prisma);
  const [me, tecnici, categorie, sync] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    prisma.user.findMany({ where: { colore: { not: null } }, select: { id: true, name: true, email: true, colore: true } }),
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

      <section className="card" id="colore">
        <h3 style={{ marginTop: 0 }}>Il tuo colore nel calendario</h3>
        <p className="small mut">Ogni tecnico ha un colore diverso: scegli tra quelli liberi.</p>
        <form action={salvaColore} style={{ display: "grid", gap: 10 }}>
          <div className="colori" role="radiogroup" aria-label="Colore nel calendario">
            {COLORI_TECNICI.map(([hex, nome]) => {
              const di = tecnici.find((t) => t.colore === hex && t.id !== user.id);
              const chi = di ? di.name ?? di.email : null;
              return (
                <label key={hex} className="col" title={chi ? `${nome}: usato da ${chi}` : nome}>
                  <input type="radio" name="colore" value={hex} defaultChecked={me.colore === hex} disabled={!!di} required />
                  <span className="sw" style={{ background: hex }} aria-hidden />
                  <span className="small">{nome}{chi && <span className="mut"> · {chi}</span>}</span>
                </label>
              );
            })}
          </div>
          <div className="row">
            <button className="btn pri">Salva colore</button>
            {sp.ok === "colore" && <span className="tag ok" role="status">Colore salvato</span>}
            {sp.errore === "colore" && <span className="err small" role="alert">Colore non disponibile: scegline uno libero</span>}
          </div>
        </form>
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
