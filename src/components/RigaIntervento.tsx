import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { durata, endTime, fromDbDate } from "@/lib/date";
import type { includeLista } from "@/lib/interventi";

type R = Prisma.InterventoGetPayload<{ include: typeof includeLista }>;

const STATO = { DA_INVIARE: ["warn", "Da inviare"], INVIATO: ["ok", "Inviato"], CHIUSO: ["", "Chiuso"] } as const;

/** `mio` = intervento dell'utente: solo allora il giorno porta alla giornata da modificare. */
export default function RigaIntervento({ r, tecnico, mio = true, azioni }: { r: R; tecnico?: boolean; mio?: boolean; azioni?: React.ReactNode }) {
  const giorno = fromDbDate(r.data);
  const [cls, lab] = STATO[r.stato];
  const data = new Date(giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="r">
      <div>
        <b>{r.cliente.nome}</b>{r.progetto && <> · <span className="mut">{r.progetto.nome}</span></>}
        <div className="small mut">
          {mio ? <Link href={`/giornata?d=${giorno}`}>{data}</Link> : data}
          {" · "}{r.inizio ? `${r.inizio}–${endTime(r.inizio, r.minuti)} · ` : ""}{durata(r.minuti)}
          {" · "}{r.modo === "REMOTO" ? "Remoto" : "Onsite"}
          {r.sede && ` · ${r.sede.nome}`}{r.categoria && ` · ${r.categoria.nome}`}
          {tecnico && ` · ${r.user.name ?? r.user.email}`}
        </div>
        {r.attivitaSvolta && <div className="small" style={{ whiteSpace: "pre-line" }}>{r.attivitaSvolta}</div>}
      </div>
      <div style={{ display: "grid", gap: 6, justifyItems: "end", alignContent: "start" }}>
        <span className={"tag " + cls}>{lab}</span>
        {azioni}
      </div>
    </div>
  );
}
