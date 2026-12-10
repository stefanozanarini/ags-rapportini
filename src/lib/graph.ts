// Accesso a Microsoft Graph con i token salvati al login (tabella Account).
import { prisma } from "./db";

const GRAPH = "https://graph.microsoft.com/v1.0";
const ENTRA_ID = "microsoft-entra-id";
const SCOPES =
  "openid profile email offline_access User.Read Mail.Read Calendars.Read Calendars.Read.Shared";

function tokenEndpoint() {
  const issuer = process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER ?? "";
  // https://login.microsoftonline.com/<tenant>/v2.0 → .../<tenant>/oauth2/v2.0/token
  return issuer.replace(/\/v2\.0\/?$/, "/oauth2/v2.0/token");
}

/** Access token valido per l'utente, rinnovato col refresh token se scaduto. */
export async function graphToken(userId: string): Promise<string | null> {
  const acc = await prisma.account.findFirst({ where: { userId, provider: ENTRA_ID } });
  if (!acc?.refresh_token) return null;
  if (acc.access_token && acc.expires_at && acc.expires_at * 1000 > Date.now() + 60_000) {
    return acc.access_token;
  }
  const res = await fetch(tokenEndpoint(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.AUTH_MICROSOFT_ENTRA_ID_ID ?? "",
      client_secret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET ?? "",
      refresh_token: acc.refresh_token,
      scope: SCOPES,
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Rinnovo token fallito: ${j.error_description ?? j.error ?? res.status}`);
  await prisma.account.update({
    where: { id: acc.id },
    data: {
      access_token: j.access_token,
      refresh_token: j.refresh_token ?? acc.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(j.expires_in ?? 3600),
    },
  });
  return j.access_token;
}

/** GET su Graph seguendo la paginazione (@odata.nextLink). */
export async function graphList<T>(token: string, path: string, max = 1000): Promise<T[]> {
  const out: T[] = [];
  let url: string | undefined = path.startsWith("http") ? path : GRAPH + path;
  while (url && out.length < max) {
    const res: Response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="UTC"' },
    });
    if (!res.ok) throw new Error(`Graph ${res.status} su ${url.replace(GRAPH, "")}: ${await res.text()}`);
    const j: { value: T[]; "@odata.nextLink"?: string } = await res.json();
    out.push(...j.value);
    url = j["@odata.nextLink"];
  }
  return out;
}
