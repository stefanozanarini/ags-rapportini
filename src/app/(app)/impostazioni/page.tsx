import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { salvaCategorie, salvaNome } from "./actions";

export default async function Impostazioni() {
  const user = await requireUser();
  const [me, categorie, sync] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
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
        <h3 style={{ marginTop: 0 }}>Categorie</h3>
        <form action={salvaCategorie} style={{ display: "grid", gap: 8 }}>
          <textarea className="in" name="categorie" defaultValue={categorie.map((c) => c.nome).join(", ")} />
          <div><button className="btn pri">Salva categorie</button></div>
        </form>
      </section>
    </div>
  );
}
