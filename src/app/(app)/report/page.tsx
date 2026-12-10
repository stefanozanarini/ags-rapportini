import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { durata, endTime, fromDbDate } from "@/lib/date";
import { interventiCliente, periodo } from "@/lib/report";
import Stampa from "./Stampa";

const giornoIt = (d: string) => new Date(d + "T12:00").toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" });
const STATO = { DA_INVIARE: "Da inviare", INVIATO: "Inviato", CHIUSO: "Chiuso" } as const;

export default async function Report({ searchParams }: { searchParams: Promise<{ cliente?: string; da?: string; a?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const [da, a] = periodo(sp.da, sp.a);
  const clienti = await prisma.cliente.findMany({ orderBy: [{ attivo: "desc" }, { nome: "asc" }], select: { id: true, nome: true, attivo: true } });
  const cliente = clienti.find((c) => c.id === sp.cliente);
  const righe = cliente ? await interventiCliente(cliente.id, da, a) : [];

  const tot = righe.reduce((s, r) => s + r.minuti, 0);
  const onsite = righe.filter((r) => r.modo === "ONSITE").reduce((s, r) => s + r.minuti, 0);
  const perTecnico = [...righe.reduce((m, r) => {
    const n = r.user.name ?? r.user.email ?? "?";
    return m.set(n, (m.get(n) ?? 0) + r.minuti);
  }, new Map<string, number>())].sort((x, y) => y[1] - x[1]);
  const csv = cliente ? `/api/report?${new URLSearchParams({ cliente: cliente.id, da, a })}` : "";

  return (
    <>
      <h2 className="h2 noprint">Report cliente</h2>
      <form className="row noprint" style={{ marginBottom: 14 }}>
        <label className="f" style={{ flex: 1, minWidth: 220 }}>Cliente
          <select className="in" name="cliente" defaultValue={cliente?.id ?? ""} required>
            <option value="" disabled>— Scegli il cliente —</option>
            {clienti.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.attivo ? "" : " (non attivo)"}</option>)}
          </select>
        </label>
        <label className="f">Dal<input className="in" type="date" name="da" defaultValue={da} required /></label>
        <label className="f">Al<input className="in" type="date" name="a" defaultValue={a} required /></label>
        <button className="btn pri" style={{ alignSelf: "end" }}>Genera report</button>
      </form>

      {!cliente && <p className="mut">Scegli un cliente e il periodo per vedere tutte le attività svolte.</p>}

      {cliente && (
        <section className="report">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "start" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 22 }}>{cliente.nome}</h3>
              <p className="mut" style={{ margin: "2px 0 0" }}>Attività dal {giornoIt(da)} al {giornoIt(a)}</p>
            </div>
            {righe.length > 0 && (
              <div className="row noprint">
                <Stampa />
                <a className="btn sm" href={csv} download>⬇ CSV</a>
              </div>
            )}
          </div>

          {righe.length === 0 ? <p className="mut">Nessun intervento nel periodo.</p> : (
            <>
              <div className="kpi">
                <div><b>{righe.length}</b><span>interventi</span></div>
                <div><b>{durata(tot)}</b><span>totale</span></div>
                <div><b>{durata(onsite)}</b><span>onsite</span></div>
                <div><b>{durata(tot - onsite)}</b><span>remoto</span></div>
              </div>
              {perTecnico.length > 1 && (
                <p className="small">Per tecnico: {perTecnico.map(([n, m]) => `${n} ${durata(m)}`).join(" · ")}</p>
              )}
              <div className="rtab">
                <table>
                  <thead>
                    <tr><th>Data</th><th>Orario</th><th>Durata</th><th>Tecnico</th><th>Modalità</th><th>Attività svolta</th><th className="noprint">Stato</th></tr>
                  </thead>
                  <tbody>
                    {righe.map((r) => (
                      <tr key={r.id}>
                        <td>{giornoIt(fromDbDate(r.data))}</td>
                        <td>{r.inizio ? `${r.inizio}–${endTime(r.inizio, r.minuti)}` : "—"}</td>
                        <td>{durata(r.minuti)}</td>
                        <td>{r.user.name ?? r.user.email}</td>
                        <td>
                          {r.modo === "REMOTO" ? "Remoto" : "Onsite"}
                          {r.sede && <div className="small mut">{r.sede.nome}</div>}
                        </td>
                        <td>
                          {(r.progetto || r.categoria) && (
                            <div className="small mut">{[r.progetto && `Progetto ${r.progetto.nome}`, r.categoria?.nome].filter(Boolean).join(" · ")}</div>
                          )}
                          <div style={{ whiteSpace: "pre-line" }}>{r.attivitaSvolta || "—"}</div>
                        </td>
                        <td className="noprint"><span className="small">{STATO[r.stato]}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
