"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import itLocale from "@fullcalendar/core/locales/it";
import type { EventInput, EventSourceFuncArg } from "@fullcalendar/core";
import { endTime } from "@/lib/date";

type Riga = {
  id: string; giorno: string; inizio: string | null; minuti: number; cliente: string; tecnico: string;
  modo: "ONSITE" | "REMOTO"; progetto: string | null; sede: string | null; attivita: string;
  stato: "DA_INVIARE" | "INVIATO" | "CHIUSO";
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

export default function Calendario({ admin, io, tecnici }: {
  admin: boolean; io: string; tecnici: { id: string; nome: string }[];
}) {
  const router = useRouter();
  const ref = useRef<FullCalendar>(null);
  const [tecnico, setTecnico] = useState(io);
  const [stretto, setStretto] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = matchMedia("(max-width: 700px)");
    setStretto(mq.matches);
    let v: string | null = null;
    try { v = sessionStorage.getItem(KEY_VISTA); } catch {}
    if (v && VISTE.includes(v)) ref.current?.getApi().changeView(v);
    else if (mq.matches) ref.current?.getApi().changeView("listWeek");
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
    const evento = id ? (ref.current?.getApi().getEventById(id)?.extendedProps as Riga) ?? null : null;
    // Tiene il menu dentro la finestra
    setMenu({ x: Math.min(e.clientX, innerWidth - 250), y: Math.min(e.clientY, innerHeight - 140), ...p, evento });
  };

  const nuovo = (m: Menu) => {
    const q = new URLSearchParams({ d: m.giorno, nuovo: m.ora ?? "" });
    router.push(`/giornata?${q}`);
  };

  // Funzione stabile: FullCalendar ricarica gli eventi quando cambia (cioè quando cambia il tecnico)
  const eventi = useCallback(async (arg: EventSourceFuncArg): Promise<EventInput[]> => {
    const q = new URLSearchParams({ start: arg.startStr, end: arg.endStr });
    if (admin) q.set("tecnico", tecnico);
    const res = await fetch(`/api/interventi?${q}`);
    if (!res.ok) throw new Error("Caricamento interventi non riuscito");
    const righe: Riga[] = await res.json();
    return righe.map((r) => {
      const titolo = [r.cliente, admin && tecnico === "" ? r.tecnico : null, r.progetto].filter(Boolean).join(" · ");
      const base = {
        id: r.id,
        title: titolo,
        color: COLORE[r.stato],
        extendedProps: r,
      };
      if (!r.inizio) return { ...base, start: r.giorno, allDay: true };
      const fine = endTime(r.inizio, r.minuti);
      return { ...base, start: `${r.giorno}T${r.inizio}`, end: fine > r.inizio ? `${r.giorno}T${fine}` : undefined };
    });
  }, [admin, tecnico]);

  return (
    <>
      {admin && (
        <div className="row" style={{ marginBottom: 10 }}>
          <label className="f" style={{ minWidth: 240 }}>Tecnico
            <select className="in" value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
              <option value="">Tutti i tecnici</option>
              {tecnici.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </select>
          </label>
        </div>
      )}
      <div className="calwrap" onContextMenu={apriMenu}>
        <FullCalendar
          ref={ref}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          locale={itLocale}
          initialView="settimanaLavorativa"
          headerToolbar={stretto
            ? { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridDay,listWeek" }
            : { left: "prev,next today", center: "title", right: "dayGridMonth,settimanaLavorativa,timeGridWeek,timeGridDay,listWeek" }}
          views={{
            dayGridMonth: { buttonText: "Mese" },
            settimanaLavorativa: { type: "timeGrid", duration: { weeks: 1 }, weekends: false, buttonText: "Sett. lavorativa" },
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
          height="auto"
          dayMaxEvents={4}
          events={eventi}
          datesSet={(a) => { try { sessionStorage.setItem(KEY_VISTA, a.view.type); } catch {} }}
          dateClick={(a) => router.push(`/giornata?d=${a.dateStr.slice(0, 10)}`)}
          eventClick={(a) => router.push(`/giornata?d=${(a.event.extendedProps as Riga).giorno}`)}
          eventDidMount={(a) => {
            const r = a.event.extendedProps as Riga;
            a.el.title = [r.cliente, r.tecnico, r.attivita].filter(Boolean).join("\n");
            a.el.dataset.ev = r.id;
          }}
        />
      </div>
      {menu && (
        <div ref={menuRef} className="cmenu" role="menu" style={{ left: menu.x, top: menu.y }}>
          <div className="tit">
            {new Date(menu.giorno + "T12:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}
            {menu.ora && ` · ${menu.ora}`}
          </div>
          <button role="menuitem" onClick={() => nuovo(menu)}>
            ＋ Nuovo intervento{menu.ora ? ` alle ${menu.ora}` : ""}
          </button>
          {menu.evento && (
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
        Clicca un giorno o un intervento per aprire la giornata; tasto destro per creare un intervento a quell&apos;ora.
      </p>
    </>
  );
}
