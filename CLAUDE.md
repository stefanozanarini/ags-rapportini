# AGS Rapportini

Software web (PC + mobile) per AGS MEDIA srl: gestione chiamate, rapportini di intervento dei tecnici e generazione report.

## Requisiti fondamentali (tenerli sempre presenti)

1. **Raccolta automatica delle attività** – i tecnici fanno fatica a segnare appuntamenti, uscite, telefonate. L'app si interfaccia con fonti esterne:
   - Microsoft 365 (Graph API): mail inviate/ricevute, calendario personale e calendari condivisi
   - WhatsApp, SMS, telefonate (fonti da definire: vedi "Integrazioni")
2. **Suggerimenti in compilazione** – quando il tecnico compila le ore di una giornata vede come suggerimenti mail inviate/ricevute, riunioni del calendario, messaggi WhatsApp ecc. di quel giorno; un suggerimento si trasforma in intervento con un tap (cliente dedotto da dominio email / contatto).
3. **Web responsive** – usabile da PC e da smartphone (PWA installabile).
4. **Vista calendario** degli interventi stile Outlook Web: mese / settimana / settimana lavorativa / giorno / agenda.
5. **Interfaccia** basata sul prototipo in `docs/riferimenti/prototipo-interfaccia.html` (copia dell'artefatto claude.ai `8iNisV5EpoXua1LnZRWzbt`).

## Vincoli di deploy

- **Tutto lo stack gira su container Linux** (Docker / Docker Compose): app, database, worker di sincronizzazione, reverse proxy. Nessun servizio che richieda Windows o PaaS proprietari.

## Architettura

- Next.js 15 (App Router, TypeScript) per UI + API + server actions; PostgreSQL con Prisma 6 (`prisma/schema.prisma`).
- Auth.js v5 (`src/auth.ts`): login Microsoft Entra ID con scope Graph; login di sviluppo con `AUTH_DEV_LOGIN=true`.
- `src/lib/sync-m365.ts`: legge mail inbox/inviate e calendari (anche condivisi) → tabella `Attivita` (suggerimenti). Usato dal worker (`worker/index.ts`) e da `POST /api/sync`.
- `src/lib/match.ts`: cliente riconosciuto da dominio email / telefono.
- Pagine in `src/app/(app)/`: giornata, calendario (FullCalendar), storico, rapportini, report (per cliente), clienti (solo admin), impostazioni.
- Visibilità: tutti i tecnici vedono gli interventi di tutti (calendario e storico hanno il filtro tecnico, di default i propri; il report cliente li mostra tutti), ma modificano/spostano/eliminano solo i propri non ancora inviati (controllo lato server con `userId`); in calendario quelli altrui sono tratteggiati e in sola lettura. I clienti li crea solo l'admin; nella giornata si scelgono da elenco. Anche le categorie sono per cliente (`Categoria.clienteId`, definite in Clienti dall'admin) e nella giornata sono un menu a tendina con quelle del cliente scelto.
- `android-app/`: app Android Capacitor 8 che apre il server (https://10.34.2.6:8444, raggiungibile da fuori solo in VPN) fidandosi della CA interna di Caddy; base per le future fonti native (SMS, chiamate, notifiche). Build: vedi README (Gradle in container JDK 21 con l'SDK di Android Studio; chiave di firma in `android-app/keystore/`, fuori da git). Nell'app WebView "Stampa/PDF" e "CSV" del report non funzionano ancora.
- Promemoria (`Promemoria` nello schema): appuntamenti personali creati dal calendario (tasto destro); tabella separata da `Intervento`, quindi mai in rapportini, storico, report o totali; visibili a tutti i tecnici, modificabili/spostabili solo dall'autore.
- Colori: ogni tecnico ha un colore personale unico (`User.colore`, tavolozza in `src/lib/colori.ts`), scelto in Impostazioni tra quelli liberi; chi non l'ha scelto riceve il primo libero. Nel calendario il colore indica il tecnico, lo stato è un segno nel titolo (✓ inviato, 🔒 chiuso).
- Container con `TZ=Europe/Rome`; giorni come stringhe `YYYY-MM-DD` (helper in `src/lib/date.ts`).
- Comandi: tutto via Docker (Node 22 in container; l'host ha Node 18). Typecheck: `docker run --rm -v "$PWD":/app -w /app node:22-bookworm-slim npx tsc --noEmit`.

## Da fare

- Rapportini: invio al cliente con firma su canvas, PDF, "Invia senza firma" (ora c'è solo "Chiudi senza firma").
- Gestione chiamate (modello `Chiamata` già nello schema, manca la UI).
- Fonti WhatsApp/SMS/telefonate (fonti già previste nell'enum `Fonte`).
- Report per tecnico/periodo (il report per cliente c'è: `src/app/(app)/report`).

## Integrazioni: note di fattibilità

- WhatsApp personale, SMS e registro chiamate **non** sono leggibili da una web app. Opzioni: app companion Android (notifiche WhatsApp, SMS, call log), import CDR dal centralino VoIP, WhatsApp Business API se c'è un numero aziendale condiviso. iPhone non consente l'accesso a SMS e chiamate.

## Prototipo: cosa riprendere

- Sezioni: **Giornata** (inserimento), **Storico**, **Rapportini** (Da inviare / Inviati / Chiusi), **Impostazioni** (anagrafica).
- Intervento: cliente, data, ora inizio + durata (fine calcolata), modalità Onsite/Remoto, tipo Standard/Progetto (+ progetto), attività svolta, sede, categoria, tecnico, ordine.
- Rapportino: email destinatario, anteprima, firma cliente su canvas (dito/mouse), nome firmatario; azioni "Conferma e invia", "Invia senza firma", "Chiudi senza firma"; PDF con intestazione AGS MEDIA.
- Anagrafica: clienti (email rapportini, sedi, progetti), categorie, tecnici; ruolo admin vede tutti i tecnici.
- Stile: blu AGS `#1d3fb5` per header e stati selezionati, card bianche su fondo `#eef2fb`, verde = inviato, ambra = da inviare, font Figtree, light/dark.
