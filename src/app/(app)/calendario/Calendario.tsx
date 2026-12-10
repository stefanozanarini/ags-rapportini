"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import itLocale from "@fullcalendar/core/locales/it";
import type { EventChangeArg, EventInput, EventSourceFuncArg } from "@fullcalendar/core";
import { dayKey, endTime, hhmm } from "@/lib/date";
import { spostaIntervento } from "./actions";

type Riga = {
  id: string; giorno: string; inizio: string | null; minuti: number; cliente: string; tecnico: string;
  modo: "ONSITE" | "REMOTO"; progetto: string | null; sede: string | null; attivita: string;
  stato: "DA_INVIARE" | "INVIATO" | "CHIUSO"; mio: boolean;
};

const COLORE = { DA_INVIARE: "#1d3fb5", INVIATO: "#2f7d32", CHIUSO: "#5b6585" } as const;
const VISTE = ["dayGridMonth", "settimanaLavorativa", "timeGridWeek", "timeGridDay", "listWeek"];
// La vista scelta resta per la sessione del browser; ogni nuovo accesso parte dalla settimana lavorativa
const KEY_VISTA = "cal-vista";
const MIN_SLOT = 15;

type Menu = { x: number; y: number; giorno: string; ora: string | null; evento: Riga | null };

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

export default function Calendario({ io, tecnici }: { io: string; tecnici: { id: string; nome: string }[] }) {
  const router = useRouter();
  const ref = useRef<FullCalendar>(null);
  const [tecnico, setTecnico] = useState(io);
  const [stretto, setStretto] = useState(false);
  // Vista iniziale letta dal browser: il calendario si monta solo dopo averla scelta
  const [vista, setVista] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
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

  const apriMenu = (e: React.MouseEvent) => {
    const p = puntoCalendario(e.clientX, e.clientY);
    if (!p) return;
    e.preventDefault();
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-ev]")?.dataset.ev;
    // Sui touch la pressione prolungata su un evento serve a trascinarlo, non al menu
    if (id && matchMedia("(pointer: coarse)").matches) return;
    const evento = id ? (ref.current?.getApi().getEventById(id)?.extendedProps as Riga) ?? null : null;
    // Tiene il menu dentro la finestra
    setMenu({ x: Math.min(e.clientX, innerWidth - 250), y: Math.min(e.clientY, innerHeight - 140), ...p, evento });
  };

  const sposta = async (a: EventChangeArg) => {
    const ev = a.event, r = ev.extendedProps as Riga;
    const inizio = ev.allDay || !ev.start ? null : hhmm(ev.start);
    const minuti = !ev.allDay && ev.start && ev.end ? Math.round((ev.end.getTime() - ev.start.getTime()) / 60_000) : r.minuti;
    const esito = await spostaIntervento(r.id, dayKey(ev.start!), inizio, minuti).catch(() => null);
    if (!esito?.ok) {
      a.revert();
      alert(esito?.errore ?? "Spostamento non riuscito");
      return;
    }
    // Ricarica: aggiorna orari, titolo e dati del menu
    ref.current?.getApi().refetchEvents();
  };

  const nuovo = (m: Menu) => {
    const q = new URLSearchParams({ d: m.giorno, nuovo: m.ora ?? "" });
    router.push(`/giornata?${q}`);
  };

  // Funzione stabile: FullCalendar ricarica gli eventi quando cambia (cioè quando cambia il tecnico)
  const eventi = useCallback(async (arg: EventSourceFuncArg): Promise<EventInput[]> => {
    const q = new URLSearchParams({ start: arg.startStr, end: arg.endStr });
    q.set("tecnico", tecnico);
    const res = await fetch(`/api/interventi?${q}`);
    if (!res.ok) throw new Error("Caricamento interventi non riuscito");
    const righe: Riga[] = await res.json();
    return righe.map((r) => {
      const titolo = [r.cliente, tecnico === "" ? r.tecnico : null, r.progetto].filter(Boolean).join(" · ");
      const base = {
        id: r.id,
        title: titolo,
        color: COLORE[r.stato],
        classNames: r.mio ? [] : ["altrui"],
        // Si trascinano solo i propri interventi non ancora inviati
        editable: r.mio && r.stato === "DA_INVIARE",
        extendedProps: r,
      };
      if (!r.inizio) return { ...base, start: r.giorno, allDay: true };
      const fine = endTime(r.inizio, r.minuti);
      return { ...base, start: `${r.giorno}T${r.inizio}`, end: fine > r.inizio ? `${r.giorno}T${fine}` : undefined };
    });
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
          eventClick={(a) => {
            const r = a.event.extendedProps as Riga;
            // Gli interventi degli altri tecnici si consultano soltanto
            if (r.mio) router.push(`/giornata?d=${r.giorno}`);
            else setMenu({ x: Math.min(a.jsEvent.clientX, innerWidth - 300), y: Math.min(a.jsEvent.clientY, innerHeight - 260), giorno: r.giorno, ora: null, evento: r });
          }}
          eventDidMount={(a) => {
            const r = a.event.extendedProps as Riga;
            a.el.title = [r.cliente, r.tecnico, r.attivita].filter(Boolean).join("\n");
            a.el.dataset.ev = r.id;
          }}
        />}
      </div>
      {menu && (
        <div ref={menuRef} className="cmenu" role="menu" style={{ left: menu.x, top: menu.y }}>
          <div className="tit">
            {new Date(menu.giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}
            {menu.ora && ` · ${menu.ora}`}
          </div>
          {menu.evento && !menu.evento.mio && (
            <div className="dett">
              <b>{menu.evento.cliente}</b>{menu.evento.progetto && ` · ${menu.evento.progetto}`}
              <div className="small mut">
                {menu.evento.tecnico} · {menu.evento.inizio ? `${menu.evento.inizio}–${endTime(menu.evento.inizio, menu.evento.minuti)}` : "senza orario"}
                {" · "}{menu.evento.modo === "REMOTO" ? "Remoto" : "Onsite"}{menu.evento.sede && ` · ${menu.evento.sede}`}
              </div>
              {menu.evento.attivita && <div className="small" style={{ whiteSpace: "pre-line" }}>{menu.evento.attivita}</div>}
              <div className="small mut">Intervento di un altro tecnico: sola lettura</div>
            </div>
          )}
          <button role="menuitem" onClick={() => nuovo(menu)}>
            ＋ Nuovo intervento{menu.ora ? ` alle ${menu.ora}` : ""}
          </button>
          {menu.evento?.mio && (
            <button role="menuitem" onClick={() => router.push(`/giornata?d=${menu.evento!.giorno}`)}>
              ✏️ Apri {menu.evento.cliente}
            </button>
          )}
          <button role="menuitem" onClick={() => router.push(`/giornata?d=${menu.giorno}`)}>📝 Apri la giornata</button>
        </div>
      )}
      <p className="small mut">
        <span className="tag" style={{ background: COLORE.DA_INVIARE, color: "#fff" }}>Da inviare</span>{" "}
        <span className="tag" style={{ background: COLORE.INVIATO, color: "#fff" }}>Inviato</span>{" "}
        <span className="tag" style={{ background: COLORE.CHIUSO, color: "#fff" }}>Chiuso</span>{" "}
        Clicca un giorno o un tuo intervento per aprire la giornata; trascinalo per spostarlo; tasto destro per creare un intervento a quell&apos;ora.
        Gli interventi degli altri tecnici (tratteggiati) sono in sola lettura.
      </p>
    </>
  );
}
