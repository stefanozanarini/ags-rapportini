"use client";
import { useEffect, useRef, useState } from "react";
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
const KEY_VISTA = "cal-vista";

export default function Calendario({ admin, io, tecnici }: {
  admin: boolean; io: string; tecnici: { id: string; nome: string }[];
}) {
  const router = useRouter();
  const ref = useRef<FullCalendar>(null);
  const [tecnico, setTecnico] = useState(io);
  const [stretto, setStretto] = useState(false);

  useEffect(() => {
    const mq = matchMedia("(max-width: 700px)");
    setStretto(mq.matches);
    let v: string | null = null;
    try { v = localStorage.getItem(KEY_VISTA); } catch {}
    if (v && VISTE.includes(v)) ref.current?.getApi().changeView(v);
    else if (mq.matches) ref.current?.getApi().changeView("listWeek");
  }, []);

  useEffect(() => { ref.current?.getApi().refetchEvents(); }, [tecnico]);

  const eventi = async (arg: EventSourceFuncArg): Promise<EventInput[]> => {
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
  };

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
      <div className="calwrap">
        <FullCalendar
          ref={ref}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          locale={itLocale}
          initialView="dayGridMonth"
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
          datesSet={(a) => { try { localStorage.setItem(KEY_VISTA, a.view.type); } catch {} }}
          dateClick={(a) => router.push(`/giornata?d=${a.dateStr.slice(0, 10)}`)}
          eventClick={(a) => router.push(`/giornata?d=${(a.event.extendedProps as Riga).giorno}`)}
          eventDidMount={(a) => {
            const r = a.event.extendedProps as Riga;
            a.el.title = [r.cliente, r.tecnico, r.attivita].filter(Boolean).join("\n");
          }}
        />
      </div>
      <p className="small mut">
        <span className="tag" style={{ background: COLORE.DA_INVIARE, color: "#fff" }}>Da inviare</span>{" "}
        <span className="tag" style={{ background: COLORE.INVIATO, color: "#fff" }}>Inviato</span>{" "}
        <span className="tag" style={{ background: COLORE.CHIUSO, color: "#fff" }}>Chiuso</span>{" "}
        Clicca un giorno o un intervento per aprire la giornata.
      </p>
    </>
  );
}
