"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import itLocale from "@fullcalendar/core/locales/it";
import type { DateSelectArg, EventChangeArg, EventInput, EventSourceFuncArg } from "@fullcalendar/core";
import { dayKey, durata, endTime, hhmm } from "@/lib/date";
import {
  eliminaPromemoria, incollaIntervento, salvaPromemoria, spostaIntervento, spostaPromemoria, type PromemoriaInput,
} from "./actions";

type Riga = {
  id: string; giorno: string; inizio: string | null; minuti: number; cliente: string; tecnico: string;
  modo: "ONSITE" | "REMOTO"; tipo: "STANDARD" | "PROGETTO"; progetto: string | null; sede: string | null;
  categoria: string | null; attivita: string; colore: string | null;
  stato: "DA_INVIARE" | "INVIATO" | "CHIUSO"; mio: boolean;
};

/** Promemoria personale: nel calendario ma fuori da rapportini, report e totali. */
type Prom = { id: string; giorno: string; inizio: string | null; minuti: number; titolo: string; note: string; autore: string; colore: string | null; mio: boolean };

const COLORE = { DA_INVIARE: "#1d3fb5", INVIATO: "#2f7d32", CHIUSO: "#5b6585" } as const;
const STATO = { DA_INVIARE: "Da inviare", INVIATO: "Inviato", CHIUSO: "Chiuso" } as const;
// Nel calendario il colore indica il tecnico; lo stato è un segno davanti al titolo
const SEGNO = { DA_INVIARE: "", INVIATO: "✓ ", CHIUSO: "🔒 " } as const;
const SENZA_COLORE = "#6b7280";
const VISTE = ["dayGridMonth", "settimanaLavorativa", "timeGridWeek", "timeGridDay", "listWeek"];
// La vista scelta resta per la sessione del browser; ogni nuovo accesso parte dalla settimana lavorativa
const KEY_VISTA = "cal-vista";
const MIN_SLOT = 15;

// minuti: durata dell'intervallo selezionato trascinando col mouse (null = clic destro su un punto)
type Menu = { x: number; y: number; giorno: string; ora: string | null; minuti: number | null; evento: Riga | null; prom: Prom | null };

/** " 10:00–11:30" per un intervallo selezionato, " alle 10:00" per un punto, "" senza orario. */
const quando = (m: Menu) => (!m.ora ? "" : m.minuti ? ` ${m.ora}–${endTime(m.ora, m.minuti)}` : ` alle ${m.ora}`);
const DURATE = [15, 30, 45, 60, 90, 120, 180, 240, 480];
const promDi = (props: object) => (props as { prom?: Prom }).prom;

/** Giorno e ora (arrotondata a 15 minuti) sotto il puntatore, nelle viste a griglia. */
function puntoCalendario(x: number, y: number) {
  const els = document.elementsFromPoint(x, y);
  const giorno = els.map((e) => e.closest<HTMLElement>("[data-date]")?.dataset.date).find(Boolean)?.slice(0, 10);
  if (!giorno) return null;
  const slot = els.map((e) => e.closest<HTMLElement>(".fc-timegrid-slot-lane[data-time]")).find(Boolean);
  if (!slot?.dataset.time) return { giorno, ora: null };
  const [h, m] = slot.dataset.time.split(":").map(Number);
  const box = slot.getBoundingClientRect();
  const extra = Math.floor(((y - box.top) / box.height) * 30 / MIN_SLOT) * MIN_SLOT;
  const tot = h * 60 + m + Math.min(Math.max(extra, 0), 30 - MIN_SLOT);
  return { giorno, ora: `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}` };
}

export default function Calendario({ io, tecnici }: { io: string; tecnici: { id: string; nome: string; colore: string | null }[] }) {
  const router = useRouter();
  const ref = useRef<FullCalendar>(null);
  const [tecnico, setTecnico] = useState(io);
  const [stretto, setStretto] = useState(false);
  // Vista iniziale letta dal browser: il calendario si monta solo dopo averla scelta
  const [vista, setVista] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  // Intervento copiato col menu, da incollare in un altro giorno/ora
  const [copiato, setCopiato] = useState<Riga | null>(null);
  // Intervento selezionato (clic): riepilogo nel pannello a destra
  const [sel, setSel] = useState<Riga | null>(null);
  const [selProm, setSelProm] = useState<Prom | null>(null);
  // Promemoria in creazione/modifica nella finestra di dialogo
  const [dlg, setDlg] = useState<PromemoriaInput | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStretto(matchMedia("(max-width: 700px)").matches);
    let v: string | null = null;
    try { v = sessionStorage.getItem(KEY_VISTA); } catch {}
    setVista(v && VISTE.includes(v) ? v : "settimanaLavorativa");
  }, []);

  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector("button")?.focus();
    const chiudi = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.type === "pointerdown" && menuRef.current?.contains(e.target as Node)) return;
      setMenu(null);
    };
    addEventListener("pointerdown", chiudi);
    addEventListener("keydown", chiudi);
    addEventListener("scroll", chiudi, true);
    return () => {
      removeEventListener("pointerdown", chiudi);
      removeEventListener("keydown", chiudi);
      removeEventListener("scroll", chiudi, true);
    };
  }, [menu]);

  useEffect(() => { if (!menu) ref.current?.getApi().unselect(); }, [menu]);

  const apriMenu = (e: React.MouseEvent) => {
    const p = puntoCalendario(e.clientX, e.clientY);
    if (!p) return;
    e.preventDefault();
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-ev]")?.dataset.ev;
    // Sui touch la pressione prolungata su un evento serve a trascinarlo, non al menu
    if (id && matchMedia("(pointer: coarse)").matches) return;
    const props = id ? ref.current?.getApi().getEventById(id)?.extendedProps : undefined;
    const prom = props ? promDi(props) ?? null : null;
    const evento = props && !prom ? (props as Riga) : null;
    if (evento) seleziona(evento);
    if (prom) seleziona(null, prom);
    // Tiene il menu dentro la finestra
    setMenu({ x: Math.min(e.clientX, innerWidth - 250), y: Math.min(e.clientY, innerHeight - 180), ...p, minuti: null, evento, prom });
  };

  /** Intervallo selezionato trascinando: menu per creare intervento o promemoria di quella durata. */
  const selezione = (a: DateSelectArg) => {
    const x = a.jsEvent?.clientX ?? innerWidth / 2, y = a.jsEvent?.clientY ?? innerHeight / 2;
    const minuti = a.allDay ? null : Math.round((a.end.getTime() - a.start.getTime()) / 60_000);
    setMenu({
      x: Math.min(x, innerWidth - 250), y: Math.min(y, innerHeight - 180),
      giorno: dayKey(a.start), ora: a.allDay ? null : hhmm(a.start), minuti, evento: null, prom: null,
    });
  };

  const seleziona = (r: Riga | null, p: Prom | null = null) => { setSel(r); setSelProm(p); };

  const sposta = async (a: EventChangeArg) => {
    const ev = a.event, prom = promDi(ev.extendedProps), r = ev.extendedProps as Riga;
    const inizio = ev.allDay || !ev.start ? null : hhmm(ev.start);
    const minuti = !ev.allDay && ev.start && ev.end ? Math.round((ev.end.getTime() - ev.start.getTime()) / 60_000) : (prom ?? r).minuti;
    const esito = await (prom
      ? spostaPromemoria(prom.id, dayKey(ev.start!), inizio, minuti)
      : spostaIntervento(r.id, dayKey(ev.start!), inizio, minuti)).catch(() => null);
    if (!esito?.ok) {
      a.revert();
      alert(esito?.errore ?? "Spostamento non riuscito");
      return;
    }
    // Ricarica: aggiorna orari, titolo e dati del menu
    ref.current?.getApi().refetchEvents();
  };

  const incolla = async (m: Menu) => {
    setMenu(null);
    const esito = await incollaIntervento(copiato!.id, m.giorno, m.ora).catch(() => null);
    if (!esito?.ok) return alert(esito?.errore ?? "Copia non riuscita");
    ref.current?.getApi().refetchEvents();
  };

  /** Apre la giornata dell'intervento in modifica (doppio clic); quelli altrui restano in sola lettura. */
  const modifica = (r: Riga) => {
    if (r.mio) router.push(`/giornata?${new URLSearchParams({ d: r.giorno, iv: r.id })}`);
    else setSel(r);
  };

  const salvaDlg = async (p: PromemoriaInput) => {
    const esito = await salvaPromemoria(p).catch(() => null);
    if (!esito?.ok) return esito?.errore ?? "Salvataggio non riuscito";
    setDlg(null);
    ref.current?.getApi().refetchEvents();
    return null;
  };

  const eliminaProm = async (p: { id?: string; titolo: string }) => {
    if (!p.id || !confirm(`Eliminare il promemoria "${p.titolo}"?`)) return;
    await eliminaPromemoria(p.id);
    setDlg(null);
    setSelProm(null);
    ref.current?.getApi().refetchEvents();
  };

  const nuovo = (m: Menu) => {
    const q = new URLSearchParams({ d: m.giorno, nuovo: m.ora ?? "" });
    if (m.minuti) q.set("min", String(m.minuti));
    router.push(`/giornata?${q}`);
  };

  // Funzione stabile: FullCalendar ricarica gli eventi quando cambia (cioè quando cambia il tecnico)
  const eventi = useCallback(async (arg: EventSourceFuncArg): Promise<EventInput[]> => {
    const q = new URLSearchParams({ start: arg.startStr, end: arg.endStr });
    q.set("tecnico", tecnico);
    const [res, resP] = await Promise.all([fetch(`/api/interventi?${q}`), fetch(`/api/promemoria?${q}`)]);
    if (!res.ok || !resP.ok) throw new Error("Caricamento calendario non riuscito");
    const righe: Riga[] = await res.json();
    const prom: Prom[] = await resP.json();
    setSel((s) => (s ? righe.find((r) => r.id === s.id) ?? s : s));
    setSelProm((s) => (s ? prom.find((p) => p.id === s.id) ?? null : s));
    const eventiProm: EventInput[] = prom.map((p) => {
      const base = {
        id: `p-${p.id}`, title: `🔔 ${[p.titolo, tecnico === "" ? p.autore : null].filter(Boolean).join(" · ")}`,
        // Visibili a tutti, ma si spostano e modificano solo i propri
        classNames: ["prom", p.mio ? "" : "altrui"], editable: p.mio, extendedProps: { prom: p },
        // Fondo ambra dei promemoria, bordo del colore di chi l'ha creato
        backgroundColor: "#fdf0e1", borderColor: p.colore ?? "#a4500b", textColor: "#7a3a06",
      };
      if (!p.inizio) return { ...base, start: p.giorno, allDay: true };
      const fine = endTime(p.inizio, p.minuti);
      return { ...base, start: `${p.giorno}T${p.inizio}`, end: fine > p.inizio ? `${p.giorno}T${fine}` : undefined };
    });
    return [...eventiProm, ...righe.map((r) => {
      const titolo = [r.cliente, tecnico === "" ? r.tecnico : null, r.progetto].filter(Boolean).join(" · ");
      const base = {
        id: r.id,
        title: SEGNO[r.stato] + titolo,
        color: r.colore ?? SENZA_COLORE,
        classNames: [r.mio ? "" : "altrui", r.stato === "CHIUSO" ? "chiuso" : ""],
        // Si trascinano solo i propri interventi non ancora inviati
        editable: r.mio && r.stato === "DA_INVIARE",
        extendedProps: r,
      };
      if (!r.inizio) return { ...base, start: r.giorno, allDay: true };
      const fine = endTime(r.inizio, r.minuti);
      return { ...base, start: `${r.giorno}T${r.inizio}`, end: fine > r.inizio ? `${r.giorno}T${fine}` : undefined };
    })];
  }, [tecnico]);

  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <label className="f" style={{ minWidth: 240 }}>Tecnico
          <select className="in" value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
            <option value="">Tutti i tecnici</option>
            {tecnici.map((t) => <option key={t.id} value={t.id}>{t.nome}{t.id === io ? " (io)" : ""}</option>)}
          </select>
        </label>
      </div>
      <div className="calgrid">
      <div className="calwrap" onContextMenu={apriMenu}>
        {vista && <FullCalendar
          ref={ref}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          locale={itLocale}
          initialView={vista}
          headerToolbar={stretto
            ? { left: "prev,next today", center: "title", right: "dayGridMonth,settimanaLavorativa,timeGridDay,listWeek" }
            : { left: "prev,next today", center: "title", right: "dayGridMonth,settimanaLavorativa,timeGridWeek,timeGridDay,listWeek" }}
          views={{
            dayGridMonth: { buttonText: "Mese" },
            settimanaLavorativa: { type: "timeGrid", duration: { weeks: 1 }, weekends: false, buttonText: stretto ? "Lun–Ven" : "Sett. lavorativa" },
            timeGridWeek: { buttonText: "Settimana" },
            timeGridDay: { buttonText: "Giorno" },
            listWeek: { buttonText: "Agenda" },
          }}
          buttonText={{ today: "Oggi" }}
          firstDay={1}
          slotMinTime="07:00:00"
          slotMaxTime="21:00:00"
          scrollTime="08:00:00"
          nowIndicator
          snapDuration="00:15:00"
          eventLongPressDelay={400}
          eventChange={sposta}
          height="auto"
          dayMaxEvents={4}
          events={eventi}
          datesSet={(a) => { try { sessionStorage.setItem(KEY_VISTA, a.view.type); } catch {} }}
          dateClick={(a) => router.push(`/giornata?d=${a.dateStr.slice(0, 10)}`)}
          // Tenendo premuto e trascinando si seleziona un intervallo nello stesso giorno
          selectable
          selectMirror
          selectMinDistance={5}
          selectAllow={(s) => s.allDay ? s.end.getTime() - s.start.getTime() <= 86_400_000 : dayKey(s.start) === dayKey(new Date(s.end.getTime() - 1))}
          select={selezione}
          eventClick={(a) => {
            const p = promDi(a.event.extendedProps);
            if (p) seleziona(null, p);
            else seleziona(a.event.extendedProps as Riga);
          }}
          eventClassNames={(a) => (a.event.id === sel?.id || a.event.id === `p-${selProm?.id}` ? ["selez"] : [])}
          eventDidMount={(a) => {
            const p = promDi(a.event.extendedProps), r = a.event.extendedProps as Riga;
            a.el.title = (p ? [p.titolo, p.note] : [r.cliente, r.tecnico, r.attivita]).filter(Boolean).join("\n");
            a.el.dataset.ev = a.event.id;
            a.el.addEventListener("dblclick", () => {
              const pp = promDi(a.event.extendedProps);
              if (pp) { if (pp.mio) setDlg(pp); else seleziona(null, pp); }
              else modifica(a.event.extendedProps as Riga);
            });
          }}
        />}
      </div>
      {selProm
        ? <RiepilogoProm p={selProm} chiudi={() => setSelProm(null)} modifica={() => setDlg(selProm)} elimina={() => eliminaProm(selProm)} />
        : <Riepilogo r={sel} copiato={copiato?.id === sel?.id} chiudi={() => setSel(null)} modifica={modifica} copia={(r) => setCopiato(r)} />}
      </div>
      {menu && (
        <div ref={menuRef} className="cmenu" role="menu" style={{ left: menu.x, top: menu.y }}>
          <div className="tit">
            {new Date(menu.giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}
            {menu.ora && ` ·${quando(menu)}`}
          </div>
          <button role="menuitem" onClick={() => nuovo(menu)}>
            ＋ Nuovo intervento{quando(menu)}
          </button>
          <button role="menuitem" onClick={() => { setDlg({ giorno: menu.giorno, inizio: menu.ora, minuti: menu.minuti ?? 30, titolo: "", note: "" }); setMenu(null); }}>
            🔔 Nuovo promemoria{quando(menu)}
          </button>
          {menu.prom?.mio && (
            <button role="menuitem" onClick={() => { setDlg(menu.prom); setMenu(null); }}>✏️ Modifica promemoria</button>
          )}
          {menu.evento?.mio && (
            <button role="menuitem" onClick={() => modifica(menu.evento!)}>✏️ Modifica {menu.evento.cliente}</button>
          )}
          {menu.evento && (
            <button role="menuitem" onClick={() => { setCopiato(menu.evento); setMenu(null); }}>📋 Copia</button>
          )}
          {copiato && (
            <button role="menuitem" onClick={() => incolla(menu)}>
              📌 Incolla {copiato.cliente}{menu.ora ? ` alle ${menu.ora}` : copiato.inizio ? ` alle ${copiato.inizio}` : ""}
            </button>
          )}
          <button role="menuitem" onClick={() => router.push(`/giornata?d=${menu.giorno}`)}>📝 Apri la giornata</button>
        </div>
      )}
      {dlg && <DialogoPromemoria p={dlg} salva={salvaDlg} elimina={() => eliminaProm(dlg)} chiudi={() => setDlg(null)} />}
      <p className="small mut">
        {tecnici.map((t) => (
          <span key={t.id}><span className="tag" style={{ background: t.colore ?? SENZA_COLORE, color: "#fff" }}>{t.nome}</span>{" "}</span>
        ))}
        <span className="tag">✓ inviato</span>{" "}<span className="tag">🔒 chiuso</span>{" "}
        Il colore si sceglie in <a href="/impostazioni#colore">Impostazioni</a>.<br />
        Clic su un intervento: riepilogo; doppio clic: modifica; trascinalo per spostarlo.
        Clic su un giorno per aprire la giornata; tasto destro per creare interventi e promemoria, copiare e incollare.
        I promemoria (🔔) sono visibili a tutti, li modifica solo chi li ha creati e non contano nei rapportini né nei report.
        Gli interventi degli altri tecnici (tratteggiati) sono in sola lettura.
      </p>
    </>
  );
}

function Riepilogo({ r, copiato, chiudi, modifica, copia }: {
  r: Riga | null; copiato: boolean; chiudi: () => void; modifica: (r: Riga) => void; copia: (r: Riga) => void;
}) {
  if (!r) {
    return (
      <aside className="riep vuoto card" aria-label="Riepilogo intervento">
        <p className="small mut" style={{ margin: 0 }}>Seleziona un intervento per vederne il riepilogo. Doppio clic per modificarlo.</p>
      </aside>
    );
  }
  const giorno = new Date(r.giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const righe: [string, string | null][] = [
    ["Data", giorno],
    ["Orario", r.inizio ? `${r.inizio}–${endTime(r.inizio, r.minuti)}` : "senza orario"],
    ["Durata", durata(r.minuti)],
    ["Tecnico", r.tecnico],
    ["Modalità", r.modo === "REMOTO" ? "Remoto" : "Onsite"],
    ["Tipo", r.tipo === "PROGETTO" ? `Progetto${r.progetto ? `: ${r.progetto}` : ""}` : "Standard"],
    ["Sede", r.sede],
    ["Categoria", r.categoria],
  ];
  const modificabile = r.mio && r.stato === "DA_INVIARE";
  return (
    <aside className="riep card" aria-label="Riepilogo intervento">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "start", flexWrap: "nowrap" }}>
        <h3>{r.cliente}</h3>
        <button className="ib" onClick={chiudi} aria-label="Chiudi riepilogo" title="Chiudi">✕</button>
      </div>
      <span className="tag" style={{ background: COLORE[r.stato], color: "#fff", justifySelf: "start" }}>{STATO[r.stato]}</span>
      <dl>
        {righe.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd style={{ textTransform: k === "Data" ? "capitalize" : undefined }}>{v}</dd></div>
        ))}
      </dl>
      <div>
        <div className="small mut" style={{ fontWeight: 600 }}>Attività svolta</div>
        <p style={{ margin: "2px 0 0", whiteSpace: "pre-line" }}>{r.attivita || "—"}</p>
      </div>
      <div className="row">
        {r.mio && <button className="btn sm pri" onClick={() => modifica(r)}>✏️ {modificabile ? "Modifica" : "Apri"}</button>}
        <button className="btn sm" onClick={() => copia(r)} disabled={copiato}>{copiato ? "✓ Copiato" : "📋 Copia"}</button>
      </div>
      {copiato && <p className="small mut" style={{ margin: 0 }}>Tasto destro su un giorno o un orario → Incolla.</p>}
      {!r.mio && <p className="small mut" style={{ margin: 0 }}>Intervento di un altro tecnico: sola lettura.</p>}
    </aside>
  );
}

function RiepilogoProm({ p, chiudi, modifica, elimina }: { p: Prom; chiudi: () => void; modifica: () => void; elimina: () => void }) {
  const giorno = new Date(p.giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <aside className="riep card" aria-label="Riepilogo promemoria">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "start", flexWrap: "nowrap" }}>
        <h3>🔔 {p.titolo}</h3>
        <button className="ib" onClick={chiudi} aria-label="Chiudi riepilogo" title="Chiudi">✕</button>
      </div>
      <span className="tag warn" style={{ justifySelf: "start" }}>Promemoria</span>
      <dl>
        <div><dt>Di</dt><dd>{p.autore}</dd></div>
        <div><dt>Data</dt><dd style={{ textTransform: "capitalize" }}>{giorno}</dd></div>
        <div><dt>Orario</dt><dd>{p.inizio ? `${p.inizio}–${endTime(p.inizio, p.minuti)}` : "tutto il giorno"}</dd></div>
      </dl>
      {p.note && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{p.note}</p>}
      {p.mio && (
        <div className="row">
          <button className="btn sm pri" onClick={modifica}>✏️ Modifica</button>
          <button className="btn sm" onClick={elimina}>🗑 Elimina</button>
        </div>
      )}
      <p className="small mut" style={{ margin: 0 }}>
        {p.mio ? "" : "Promemoria di un altro tecnico: sola lettura. "}Non conta nei rapportini, nei report e nei totali.
      </p>
    </aside>
  );
}

function DialogoPromemoria({ p, salva, elimina, chiudi }: {
  p: PromemoriaInput; salva: (p: PromemoriaInput) => Promise<string | null>; elimina: () => void; chiudi: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [v, setV] = useState(p);
  const [errore, setErrore] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const durate = DURATE.includes(v.minuti) ? DURATE : [...DURATE, v.minuti].sort((a, b) => a - b);

  return (
    <dialog ref={ref} className="dlg" onClose={chiudi} aria-labelledby="dlg-prom">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSalvando(true);
          setErrore(await salva(v));
          setSalvando(false);
        }}
      >
        <h3 id="dlg-prom">{p.id ? "Modifica promemoria" : "Nuovo promemoria"}</h3>
        <label className="f">Titolo
          <input className="in" value={v.titolo} onChange={(e) => setV({ ...v, titolo: e.target.value })} required autoFocus placeholder="Es. Chiamare Rossi per il preventivo" />
        </label>
        <div className="grid2">
          <label className="f">Giorno
            <input className="in" type="date" value={v.giorno} onChange={(e) => e.target.value && setV({ ...v, giorno: e.target.value })} required />
          </label>
          <label className="f">Ora
            <input className="in" type="time" value={v.inizio ?? ""} disabled={v.inizio === null}
              onChange={(e) => e.target.value && setV({ ...v, inizio: e.target.value })} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={v.inizio === null} onChange={(e) => setV({ ...v, inizio: e.target.checked ? null : "09:00" })} />
          Tutto il giorno
        </label>
        {v.inizio && (
          <label className="f">Durata
            <select className="in" value={v.minuti} onChange={(e) => setV({ ...v, minuti: Number(e.target.value) })}>
              {durate.map((m) => <option key={m} value={m}>{durata(m)}</option>)}
            </select>
          </label>
        )}
        <label className="f">Note
          <textarea className="in" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
        </label>
        <p className="small mut" style={{ margin: 0 }}>Il promemoria è visibile a tutti i tecnici, solo tu puoi modificarlo; non conta nei rapportini, nei report e nei totali.</p>
        {errore && <p className="small err" role="alert" style={{ margin: 0 }}>{errore}</p>}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          {p.id && <button type="button" className="btn" onClick={elimina} style={{ marginRight: "auto" }}>🗑 Elimina</button>}
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Annulla</button>
          <button className="btn pri" disabled={salvando}>{salvando ? "Salvo…" : "Salva"}</button>
        </div>
      </form>
    </dialog>
  );
}
