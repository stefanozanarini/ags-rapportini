# AGS Rapportini

Web app (PC e mobile) per i rapportini di intervento dei tecnici AGS MEDIA. Mentre il tecnico compila la giornata, l'app propone come suggerimenti le mail, gli appuntamenti e le chiamate raccolti da Microsoft 365.

## Componenti (tutti in container Linux)

| Servizio | Cosa fa |
|---|---|
| `db` | PostgreSQL 17 |
| `app` | Next.js: interfaccia e API; all'avvio applica le migrazioni |
| `worker` | ogni `SYNC_INTERVAL_MIN` minuti legge mail e calendari Microsoft 365 di ogni tecnico e li salva come suggerimenti |
| `proxy` | Caddy, HTTPS automatico su `APP_DOMAIN` |

## Avvio

```bash
cp .env.example .env    # compilare i valori
docker compose up -d --build
```

Dati di esempio (clienti, categorie e suggerimenti finti per oggi):

```bash
docker compose exec app npx tsx prisma/seed.ts demo@agsmedia.it
```

### Sviluppo locale senza Microsoft 365

In `.env` impostare `AUTH_DEV_LOGIN=true` e `AUTH_URL=http://localhost:13000`, poi:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

L'app è su http://localhost:13000 e si entra con la sola email (es. `demo@agsmedia.it` dopo il seed). **Mai attivo in produzione.**

## Deploy sulla VM 10.34.2.6

Sulla VM gira anche lo stack RMM (`/opt/open-rmm`, porte 443 e 8445): AGS Rapportini sta in `/opt/ags-rapportini` come progetto Docker separato (`name: ags-rapportini`, rete `172.30.0.0/24`, limiti di memoria) ed è pubblicato su **https://10.34.2.6:8444** con certificato autofirmato della CA interna di Caddy.

Aggiornare dopo una modifica (l'immagine si costruisce sul PC e si copia, la VM ha solo 2 CPU):

```bash
scripts/deploy-vm.sh
```

Lo script si ferma se sul disco Docker della VM (`/dati/containers`, 51 GB, condiviso con RMM) restano meno di 5 GB, e dopo l'aggiornamento rimuove l'immagine precedente. **Il disco pieno ferma anche il database di RMM**: il 10/12/2026 le immagini vecchie lasciate dagli aggiornamenti più la build cache di RMM (37 GB) l'hanno riempito, con RMM in errore per circa 9 minuti.

Il `.env` della VM (permessi 600) contiene i segreti generati sul posto, compresa la password dell'accesso di prova:

```bash
ssh -i ~/.ssh/id_ed25519_openrmm agsmedia@10.34.2.6 'grep AUTH_DEV_PASSWORD /opt/ags-rapportini/.env'
```

## App Android

`android-app/` è un'app Capacitor che apre https://10.34.2.6:8444: fuori ufficio serve la **VPN** aziendale (senza, l'app mostra "Server non raggiungibile"). Si fida della CA interna di Caddy (`android/app/src/main/res/raw/caddy_root.crt`, valida fino al 2036) senza disattivare i controlli TLS. È la base per le future funzioni native (SMS, registro chiamate, notifiche WhatsApp).

Compilazione (usa l'Android SDK di Android Studio in `~/Android/Sdk`; Gradle gira in un container con JDK 21, perché quello di Android Studio è Java 25):

```bash
cd android-app
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/app -w /app node:22-bookworm-slim sh -c "npm ci && npx cap sync android"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e GRADLE_USER_HOME=/gradle -e ANDROID_HOME=/sdk -v ~/Android/Sdk:/sdk -v ~/.gradle:/gradle -v "$PWD":/app -w /app/android eclipse-temurin:21-jdk-noble ./gradlew --no-daemon assembleRelease
```

L'APK firmato è in `android/app/build/outputs/apk/release/app-release.apk`. La chiave di firma è in `android-app/keystore/` (fuori da git): **va conservata**, perché gli aggiornamenti si installano sopra l'app solo se firmati con la stessa chiave. Per ogni nuova versione aumentare `versionCode` in `android/app/build.gradle`.

Se cambia l'indirizzo del server: `server.url` e `allowNavigation` in `capacitor.config.json`, più i link in `www/`.

## Registrazione dell'app in Microsoft Entra ID

1. Entra admin center → *Applicazioni* → *Registrazioni app* → *Nuova registrazione*, account solo del tenant AGS.
2. URI di reindirizzamento (Web): `https://<APP_DOMAIN>/api/auth/callback/microsoft-entra-id`.
3. *Certificati e segreti* → nuovo segreto client.
4. *Autorizzazioni API* → Microsoft Graph, delegate: `User.Read`, `Mail.Read`, `Calendars.Read`, `Calendars.Read.Shared`, `offline_access` → *Concedi consenso amministratore*.
5. In `.env`: `AUTH_MICROSOFT_ENTRA_ID_ID` (ID applicazione), `AUTH_MICROSOFT_ENTRA_ID_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ISSUER=https://login.microsoftonline.com/<tenant-id>/v2.0`.

Al primo accesso ogni tecnico autorizza la lettura; il worker usa il refresh token salvato. I calendari condivisi vengono letti se il tecnico li ha aggiunti in Outlook.

## Riconoscimento del cliente

I clienti li crea solo un amministratore, dalla scheda *Clienti* (visibile solo agli admin); i tecnici li scelgono da un elenco. Per ogni cliente si indicano i domini email (es. `acme.it`) e i telefoni: i suggerimenti con quella controparte vengono attribuiti al cliente, e "Aggiungi" precompila l'intervento.
