"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Fonte, Modo, StatoRapportino, TipoIntervento } from "@prisma/client";
import { addDays, durata, endTime, isHHMM, todayKey } from "@/lib/date";
import { eliminaIntervento, ignoraAttivita, salvaGiornata, salvaIntervento, type ItemInput } from "./actions";

export type Item = {
  key: string;
  id?: string;
  cliente: string;
  inizio: string;
  minuti: number;
  modo: Modo;
  tipo: TipoIntervento;
  progetto: string;
  sede: string;
  categoria: string;
  attivitaSvolta: string;
  attivitaIds: string[];
  stato?: StatoRapportino;
  /** Intervento senza orario, su tutta la giornata (nel calendario compare in "Tutto il giorno"). */
  tuttoGiorno?: boolean;
};

export type Suggerimento = {
  id: string;
  fonte: Fonte;
  ora: string;
  oraFine: string | null;
  minuti: number | null;
  titolo: string;
  controparte: string | null;
  anteprima: string | null;
  cliente: string | null;
  usato: boolean;
  ignorata: boolean;
};

type Cliente = { nome: string; sedi: string[]; progetti: string[]; categorie: string[] };

const FONTE: Record<Fonte, [string, string]> = {
  MAIL_RICEVUTA: ["📥", "Mail ricevuta"],
  MAIL_INVIATA: ["📤", "Mail inviata"],
  CALENDARIO: ["📅", "Appuntamento"],
  WHATSAPP: ["💬", "WhatsApp"],
  SMS: ["✉️", "SMS"],
  TELEFONATA: ["📞", "Telefonata"],
};

const DURATE = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 420, 480];
const nuovoKey = () => Math.random().toString(36).slice(2);
const vuoto = (): Item => ({
  key: nuovoKey(), cliente: "", inizio: "", minuti: 60, modo: "ONSITE", tipo: "STANDARD",
  progetto: "", sede: "", categoria: "", attivitaSvolta: "", attivitaIds: [],
});
const perServer = ({ key, stato, tuttoGiorno, ...x }: Item): ItemInput => (tuttoGiorno ? { ...x, inizio: "" } : x);
const GIORNATA_MINUTI = 8 * 60;

/** Fine dell'intervento che termina più tardi nella giornata: inizio proposto per il successivo. */
function fineGiornata(items: Item[]): string {
  const fini = items
    .filter((i) => isHHMM(i.inizio))
    .map((i) => [i.inizio, endTime(i.inizio, i.minuti)])
    // endTime riparte da 00:00 dopo mezzanotte: quegli interventi non propongono nulla
    .filter(([inizio, fine]) => fine > inizio)
    .map(([, fine]) => fine);
  return fini.sort().at(-1) ?? "";
}

export default function GiornataEditor(props: {
  giorno: string;
  iniziali: Item[];
  suggerimenti: Suggerimento[];
  clienti: Cliente[];
  ultimoSync: string | null;
  erroreSync: string | null;
  admin: boolean;
  /** Arrivando dal calendario (doppio clic): intervento da portare in primo piano. */
  evidenzia?: string;
  /** Arrivando dal calendario: aggiunge un intervento vuoto ("" = senza orario). */
  nuovo?: string;
  /** Durata dell'intervallo selezionato nel calendario. */
  nuovoMinuti?: number;
}) {
  const { giorno, suggerimenti, clienti } = props;
  const router = useRouter();
  const [primo] = useState(() => (props.nuovo !== undefined ? { ...vuoto(), inizio: props.nuovo || fineGiornata(props.iniziali), minuti: props.nuovoMinuti ?? 60 } : null));
  const [items, setItems] = useState<Item[]>(() => (primo ? [...props.iniziali, primo] : props.iniziali));
  // Interventi con modifiche non salvate (per chiave)
  const [modificati, setModificati] = useState<Set<string>>(() => new Set(primo ? [primo.key] : []));
  const dirty = modificati.size > 0;
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
  const [salvando, startSave] = useTransition();
  const [sincro, setSincro] = useState(false);
  const [mostraIgnorate, setMostraIgnorate] = useState(false);
  const dataRef = useRef<HTMLInputElement>(null);

  const perNome = useMemo(() => new Map(clienti.map((c) => [c.nome, c])), [clienti]);
  const totale = items.reduce((s, x) => s + (x.cliente.trim() ? x.minuti : 0), 0);
  const usatiOra = new Set(items.flatMap((i) => i.attivitaIds));

  useEffect(() => {
    // Toglie ?nuovo= dall'indirizzo: ricaricando la pagina non va riaggiunto
    if (primo) history.replaceState(null, "", `/giornata?d=${giorno}`);
  }, [primo, giorno]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", h);
    return () => removeEventListener("beforeunload", h);
  }, [dirty]);

  const vai = (d: string) => {
    if (dirty && !confirm("Ci sono modifiche non salvate. Cambiare giorno comunque?")) return;
    router.push(`/giornata?d=${d}`);
  };

  const set = (key: string, patch: Partial<Item>) => {
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
    setModificati((m) => new Set(m).add(key));
    setMsg(null);
  };

  const pulito = (key: string) => setModificati((m) => { const n = new Set(m); n.delete(key); return n; });

  const aggiungi = (it: Item) => {
    setItems((xs) => [...xs, it]);
    setModificati((m) => new Set(m).add(it.key));
  };

  const elimina = async (it: Item, n: number) => {
    if (it.id) {
      if (!confirm(`Eliminare l'intervento ${n}${it.cliente ? ` (${it.cliente})` : ""}?`)) return;
      const r = await eliminaIntervento(it.id);
      if (!r.ok) return setMsg({ t: r.errore, err: true });
      router.refresh();
    }
    setItems((xs) => xs.filter((x) => x.key !== it.key));
    pulito(it.key);
  };

  const daSuggerimento = (s: Suggerimento) => {
    // Se esiste già un intervento per lo stesso cliente lo arricchisce invece di crearne uno nuovo
    const stesso = s.cliente && items.find((i) => i.cliente === s.cliente && (!i.stato || i.stato === "DA_INVIARE"));
    if (stesso) {
      set(stesso.key, {
        attivitaIds: [...stesso.attivitaIds, s.id],
        attivitaSvolta: [stesso.attivitaSvolta, s.titolo].filter(Boolean).join("\n"),
      });
      return;
    }
    aggiungi({
      ...vuoto(),
      cliente: s.cliente ?? "",
      inizio: s.ora,
      minuti: s.minuti ?? 30,
      modo: s.fonte === "CALENDARIO" ? "ONSITE" : "REMOTO",
      attivitaSvolta: s.titolo,
      attivitaIds: [s.id],
    });
  };

  const salva = () =>
    startSave(async () => {
      const r = await salvaGiornata(giorno, items.map(perServer));
      if (r.ok) {
        const ids = new Map(items.map((x, i) => [x.key, r.ids[i]]));
        setItems((xs) => xs.flatMap((x) => {
          const id = ids.get(x.key);
          return id === null && !x.id ? [] : [{ ...x, id: id ?? x.id }];
        }));
        setModificati(new Set());
        setMsg({ t: "Giornata salvata" });
        router.refresh();
      } else setMsg({ t: r.errore, err: true });
    });

  const salvaUno = (it: Item, n: number) =>
    startSave(async () => {
      const r = await salvaIntervento(giorno, perServer(it), n - 1);
      if (r.ok) {
        setItems((xs) => xs.map((x) => (x.key === it.key ? { ...x, id: r.id } : x)));
        pulito(it.key);
        setMsg({ t: `Intervento ${n} salvato` });
        router.refresh();
      } else setMsg({ t: `Intervento ${n}: ${r.errore}`, err: true });
    });

  const sincronizza = async () => {
    setSincro(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const j = await res.json();
      setMsg(res.ok ? { t: j.saltato ? `Sincronizzazione saltata: ${j.saltato}` : `Aggiornati ${j.attivita} elementi da Microsoft 365` } : { t: j.errore, err: true });
      router.refresh();
    } finally {
      setSincro(false);
    }
  };

  const visibili = suggerimenti.filter((s) => mostraIgnorate || !s.ignorata);
  const dataLunga = new Date(giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <>
      <h2 className="h2">Inserimento giornata</h2>
      <div className="row" style={{ marginBottom: 10 }}>
        <div className="dnav" style={{ flex: 1 }}>
          <button className="ib" onClick={() => vai(addDays(giorno, -1))} aria-label="Giorno precedente">‹</button>
          <span className="lab" style={{ textTransform: "capitalize" }}>{dataLunga}</span>
          <button className="ib" onClick={() => dataRef.current?.showPicker()} aria-label="Scegli data">📅</button>
          <input ref={dataRef} type="date" className="nascosto" value={giorno} tabIndex={-1} aria-hidden
            onChange={(e) => e.target.value && vai(e.target.value)} />
          <button className="ib" onClick={() => vai(addDays(giorno, 1))} aria-label="Giorno successivo">›</button>
        </div>
        {giorno !== todayKey() && <button className="btn sm" onClick={() => vai(todayKey())}>Oggi</button>}
      </div>

      <div className="giorno">
        <section>
          <p className="totale">
            {items.length ? <>Totale: <b>{durata(totale)}</b> in {items.length} interventi</> : "Nessun intervento: aggiungine uno o parti da un suggerimento."}
          </p>
          <div className="list">
            {items.map((it, i) => (
              <Card key={it.key} n={i + 1} it={it} clienti={clienti} admin={props.admin} cliente={perNome.get(it.cliente.trim())} set={(p) => set(it.key, p)}
                modificato={modificati.has(it.key)} salvando={salvando} focus={it.key === primo?.key || (!primo && !!it.id && it.id === props.evidenzia)}
                salva={() => salvaUno(it, i + 1)} elimina={() => elimina(it, i + 1)}
                inizioProposto={fineGiornata(items.filter((x) => x.key !== it.key)) || "09:00"} />
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => aggiungi({ ...vuoto(), inizio: fineGiornata(items) })}>＋ Nuovo intervento</button>
            {items.length > 0 && (
              <button className="btn" onClick={() => {
                const u = items[items.length - 1];
                aggiungi({ ...vuoto(), cliente: u.cliente, modo: u.modo, sede: u.sede, categoria: u.categoria, tipo: u.tipo, progetto: u.progetto, inizio: fineGiornata(items) });
              }}>＋ Stesso cliente</button>
            )}
          </div>
        </section>

        <aside className="sugg card" aria-label="Suggerimenti">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h3>Suggerimenti</h3>
            <button className="btn sm" onClick={sincronizza} disabled={sincro}>{sincro ? "Aggiorno…" : "↻ Aggiorna"}</button>
          </div>
          <p className="small mut" style={{ margin: "0 0 6px" }}>
            Mail, appuntamenti e messaggi di questa giornata.
            {props.ultimoSync && <> Ultimo aggiornamento {props.ultimoSync}.</>}
          </p>
          {props.erroreSync && <p className="small err">Errore sincronizzazione: {props.erroreSync}</p>}
          {visibili.length === 0 && <p className="small mut">Nessuna attività trovata per questo giorno.</p>}
          {visibili.map((s) => {
            const usato = s.usato || usatiOra.has(s.id);
            const [ic, lab] = FONTE[s.fonte];
            return (
              <div key={s.id} className={"sg" + (usato || s.ignorata ? " usato" : "")}>
                <span className="ico" title={lab} aria-label={lab}>{ic}</span>
                <div>
                  <div className="t">{s.titolo}</div>
                  <div className="m">
                    {s.ora}{s.oraFine ? `–${s.oraFine}` : ""} · {lab}
                    {s.cliente ? <> · <b>{s.cliente}</b></> : s.controparte ? ` · ${s.controparte}` : ""}
                  </div>
                  {s.anteprima && <div className="m">{s.anteprima.slice(0, 140)}</div>}
                  <div className="a">
                    {usato ? <span className="tag ok">Registrato</span> : (
                      <button className="btn sm pri" onClick={() => daSuggerimento(s)}>＋ Aggiungi</button>
                    )}
                    {!usato && (
                      <button className="btn sm" onClick={() => ignoraAttivita(s.id, !s.ignorata)}>{s.ignorata ? "Ripristina" : "Ignora"}</button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {suggerimenti.some((s) => s.ignorata) && (
            <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setMostraIgnorate((v) => !v)}>
              {mostraIgnorate ? "Nascondi ignorate" : "Mostra ignorate"}
            </button>
          )}
        </aside>
      </div>

      <div className="savebar">
        <div className="wrap">
          <span className={"st" + (dirty ? " dirty" : "") + (msg?.err ? " err" : "")}>
            {msg?.t ?? (dirty ? `${modificati.size === 1 ? "1 intervento" : `${modificati.size} interventi`} da salvare` : items.length ? "Giornata salvata" : "")}
          </span>
          <button className="btn pri" onClick={salva} disabled={salvando || !dirty}>{salvando ? "Salvo…" : "Salva giornata"}</button>
        </div>
      </div>
    </>
  );
}

function Card({ n, it, clienti, admin, cliente, set, elimina, salva, modificato, salvando, focus, inizioProposto }: {
  n: number; it: Item; clienti: Cliente[]; admin: boolean; cliente?: Cliente; set: (p: Partial<Item>) => void; elimina: () => void;
  salva: () => void; modificato: boolean; salvando: boolean; focus: boolean; inizioProposto: string;
}) {
  const bloccato = it.stato === "INVIATO" || it.stato === "CHIUSO";
  const art = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!focus) return;
    art.current?.scrollIntoView({ block: "center" });
    art.current?.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
  }, [focus]);
  const id = `iv-${it.key}`;
  const durate = DURATE.includes(it.minuti) ? DURATE : [...DURATE, it.minuti].sort((a, b) => a - b);
  return (
    <article className={"iv" + (modificato ? " mod" : "") + (focus ? " evid" : "")} ref={art}>
      <div>
        <div className="num">{n}</div>
        {!bloccato && <button className="ib del" onClick={elimina} title="Elimina intervento" aria-label={`Elimina intervento ${n}`}>🗑</button>}
      </div>
      <fieldset className="body" disabled={bloccato} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {bloccato && <span className={"tag " + (it.stato === "INVIATO" ? "ok" : "")}>{it.stato === "INVIATO" ? "Rapportino inviato" : "Chiuso"}: non modificabile</span>}
        <label className="f">Cliente
          <select className="in" value={it.cliente} required onChange={(e) => {
            // Cambiando cliente la categoria resta solo se esiste anche per il nuovo cliente
            const nuovo = clienti.find((c) => c.nome === e.target.value);
            set({ cliente: e.target.value, categoria: nuovo?.categorie.includes(it.categoria) ? it.categoria : "" });
          }}>
            <option value="">— Scegli il cliente —</option>
            {/* Un cliente non più attivo resta visibile sugli interventi già registrati */}
            {it.cliente && !cliente && <option value={it.cliente}>{it.cliente}</option>}
            {clienti.map((c) => <option key={c.nome} value={c.nome}>{c.nome}</option>)}
          </select>
        </label>
        {admin && !it.cliente && <a className="small" href="/clienti" target="_blank">＋ Nuovo cliente (si apre in un&apos;altra scheda)</a>}
        <div className="grid2">
          <label className="f">Inizio
            <input className="in" type="time" value={it.tuttoGiorno ? "" : it.inizio} disabled={it.tuttoGiorno}
              onChange={(e) => set({ inizio: e.target.value })} />
          </label>
          <label className="f">Durata
            <select className="in" value={it.minuti} onChange={(e) => set({ minuti: Number(e.target.value) })}>
              {durate.map((m) => <option key={m} value={m}>{durata(m)}</option>)}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={!!it.tuttoGiorno} onChange={(e) => set(e.target.checked
            ? { tuttoGiorno: true, inizio: "", minuti: Math.max(it.minuti, GIORNATA_MINUTI) }
            : { tuttoGiorno: false, inizio: inizioProposto, minuti: it.minuti === GIORNATA_MINUTI ? 60 : it.minuti })} />
          Tutto il giorno <span className="mut">(senza orario; la durata conta nei totali)</span>
        </label>
        {!it.tuttoGiorno && isHHMM(it.inizio) && <span className="small mut">Dalle {it.inizio} alle {endTime(it.inizio, it.minuti)}</span>}
        <div className="row">
          <div className="seg" role="group" aria-label={`Modalità intervento ${n}`}>
            <button type="button" aria-pressed={it.modo === "ONSITE"} onClick={() => set({ modo: "ONSITE" })}>📍 Onsite</button>
            <button type="button" aria-pressed={it.modo === "REMOTO"} onClick={() => set({ modo: "REMOTO" })}>🖥 Remoto</button>
          </div>
          <div className="seg" role="group" aria-label={`Tipo intervento ${n}`}>
            <button type="button" aria-pressed={it.tipo === "STANDARD"} onClick={() => set({ tipo: "STANDARD" })}>🔧 Standard</button>
            <button type="button" aria-pressed={it.tipo === "PROGETTO"} onClick={() => set({ tipo: "PROGETTO" })}>💼 Progetto</button>
          </div>
        </div>
        {it.tipo === "PROGETTO" && (
          <label className="f">Progetto
            <input className="in" list={`${id}-pj`} value={it.progetto} onChange={(e) => set({ progetto: e.target.value })} placeholder="Es. Migrazione Office 365" />
            <datalist id={`${id}-pj`}>{cliente?.progetti.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
        )}
        <label className="f">Attività svolta
          <textarea className="in" value={it.attivitaSvolta} onChange={(e) => set({ attivitaSvolta: e.target.value })} placeholder="Descrivi l'intervento" />
        </label>
        <div className="grid2">
          <label className="f">Sede
            <input className="in" list={`${id}-sd`} value={it.sede} onChange={(e) => set({ sede: e.target.value })} placeholder="Es. Milano" />
            <datalist id={`${id}-sd`}>{cliente?.sedi.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          <label className="f">Categoria
            <select className="in" value={it.categoria} onChange={(e) => set({ categoria: e.target.value })}
              disabled={!cliente?.categorie.length && !it.categoria}>
              <option value="">{!it.cliente ? "Scegli prima il cliente" : cliente?.categorie.length ? "— Nessuna —" : "Nessuna categoria per questo cliente"}</option>
              {/* Una categoria non più prevista resta visibile sugli interventi già registrati */}
              {it.categoria && !cliente?.categorie.includes(it.categoria) && <option value={it.categoria}>{it.categoria}</option>}
              {cliente?.categorie.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {it.attivitaIds.length > 0 && <span className="small mut">Collegato a {it.attivitaIds.length} suggeriment{it.attivitaIds.length > 1 ? "i" : "o"}</span>}
        {!bloccato && (
          <div className="ivfoot">
            <span className={"small " + (modificato ? "dirty" : "mut")}>{modificato ? "Non salvato" : "✓ Salvato"}</span>
            <button type="button" className="btn sm pri" onClick={salva} disabled={!modificato || salvando}>Salva intervento</button>
          </div>
        )}
      </fieldset>
    </article>
  );
}
