// Raccoglie da Microsoft 365 mail inviate/ricevute e appuntamenti (calendario personale
// e calendari condivisi aggiunti in Outlook) e li salva come Attivita = suggerimenti.
import type { Fonte, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { graphList, graphToken } from "./graph";
import { creaMatcher, dominio } from "./match";

type Addr = { emailAddress?: { name?: string; address?: string } };
type Mail = {
  id: string;
  subject?: string;
  bodyPreview?: string;
  receivedDateTime?: string;
  sentDateTime?: string;
  from?: Addr;
  toRecipients?: Addr[];
  ccRecipients?: Addr[];
};
type Evento = {
  id: string;
  subject?: string;
  bodyPreview?: string;
  isCancelled?: boolean;
  isAllDay?: boolean;
  start: { dateTime: string };
  end: { dateTime: string };
  location?: { displayName?: string };
  organizer?: Addr;
  attendees?: Addr[];
};
type Calendario = { id: string; name: string; owner?: { address?: string } };

const utc = (s: string) => new Date(s.endsWith("Z") ? s : s + "Z");
const addr = (a?: Addr) => a?.emailAddress?.address?.toLowerCase() ?? "";

export async function syncM365(userId: string, giorni = Number(process.env.SYNC_GIORNI ?? 14)) {
  const token = await graphToken(userId);
  if (!token) return { saltato: "account Microsoft non collegato" };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const interno = dominio(user.email ?? "");
  const esterno = (a: string) => !!a && dominio(a) !== interno;
  const match = creaMatcher(await prisma.cliente.findMany({ where: { attivo: true } }));

  const da = new Date(Date.now() - giorni * 86_400_000);
  const a = new Date(Date.now() + 7 * 86_400_000);
  const righe: Prisma.AttivitaCreateManyInput[] = [];
  const sel = "$select=id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime";

  const ricevute = await graphList<Mail>(
    token,
    `/me/mailFolders/inbox/messages?$filter=receivedDateTime ge ${da.toISOString()}&${sel}&$top=100`,
  );
  for (const m of ricevute) {
    righe.push(riga(userId, "MAIL_RICEVUTA", m.id, utc(m.receivedDateTime!), null, m.subject, addr(m.from), m.bodyPreview));
  }

  const inviate = await graphList<Mail>(
    token,
    `/me/mailFolders/sentitems/messages?$filter=sentDateTime ge ${da.toISOString()}&${sel}&$top=100`,
  );
  for (const m of inviate) {
    const dest = [...(m.toRecipients ?? []), ...(m.ccRecipients ?? [])].map(addr);
    const cp = dest.find(esterno) ?? dest[0] ?? "";
    righe.push(riga(userId, "MAIL_INVIATA", m.id, utc(m.sentDateTime!), null, m.subject, cp, m.bodyPreview));
  }

  const calendari = await graphList<Calendario>(token, "/me/calendars?$select=id,name,owner");
  for (const cal of calendari) {
    // Calendario condiviso da un collega: il nome finisce nel titolo del suggerimento
    const condiviso = !!cal.owner?.address && cal.owner.address.toLowerCase() !== user.email?.toLowerCase();
    const eventi = await graphList<Evento>(
      token,
      `/me/calendars/${cal.id}/calendarView?startDateTime=${da.toISOString()}&endDateTime=${a.toISOString()}` +
        "&$select=id,subject,bodyPreview,isCancelled,isAllDay,start,end,location,organizer,attendees&$top=100",
    );
    for (const e of eventi) {
      if (e.isCancelled) continue;
      const persone = [addr(e.organizer), ...(e.attendees ?? []).map(addr)];
      const cp = persone.find(esterno) ?? "";
      const luogo = e.location?.displayName;
      const titolo = (e.subject || "(senza oggetto)") + (condiviso ? ` · ${cal.name}` : "");
      righe.push(
        riga(userId, "CALENDARIO", e.id, utc(e.start.dateTime), utc(e.end.dateTime), titolo, cp,
          [luogo, e.bodyPreview].filter(Boolean).join(" — ")),
      );
    }
  }

  for (const r of righe) r.clienteId = match(r.controparte);

  // Upsert: aggiorna i dati ma non tocca le scelte del tecnico (ignorata/intervento collegato)
  for (const r of righe) {
    const { userId: u, fonte, externalId, ...dati } = r;
    await prisma.attivita.upsert({
      where: { userId_fonte_externalId: { userId: u, fonte, externalId } },
      create: r,
      update: dati,
    });
  }

  await prisma.syncStato.upsert({
    where: { userId_fonte: { userId, fonte: "m365" } },
    create: { userId, fonte: "m365", ultimoSync: new Date() },
    update: { ultimoSync: new Date(), errore: null },
  });
  return { attivita: righe.length };
}

function riga(
  userId: string, fonte: Fonte, externalId: string, inizio: Date, fine: Date | null,
  titolo: string | undefined, controparte: string, anteprima?: string,
): Prisma.AttivitaCreateManyInput {
  return {
    userId, fonte, externalId, inizio, fine,
    titolo: (titolo || "(senza oggetto)").slice(0, 300),
    controparte: controparte || null,
    anteprima: anteprima?.slice(0, 500) || null,
  };
}

export async function registraErroreSync(userId: string, e: unknown) {
  const errore = e instanceof Error ? e.message : String(e);
  await prisma.syncStato.upsert({
    where: { userId_fonte: { userId, fonte: "m365" } },
    create: { userId, fonte: "m365", errore },
    update: { errore },
  });
}
