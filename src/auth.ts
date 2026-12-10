import NextAuth, { type DefaultSession } from "next-auth";
import type { Provider } from "next-auth/providers";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";

declare module "next-auth" {
  interface Session {
    user: { id: string; ruolo: "TECNICO" | "ADMIN" } & DefaultSession["user"];
  }
}

// Permessi Graph richiesti al login: servono al worker per leggere mail e calendari.
export const GRAPH_SCOPES =
  "openid profile email offline_access User.Read Mail.Read Calendars.Read Calendars.Read.Shared";

export const ENTRA_ID = "microsoft-entra-id";
export const entraConfigured = !!process.env.AUTH_MICROSOFT_ENTRA_ID_ID;
export const devLogin = process.env.AUTH_DEV_LOGIN === "true";
export const devPassword = process.env.AUTH_DEV_PASSWORD ?? "";

const adminEmails = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const providers: Provider[] = [];

if (entraConfigured) {
  providers.push(
    MicrosoftEntraID({
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
      authorization: { params: { scope: GRAPH_SCOPES } },
    }),
  );
}

if (devLogin) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Accesso di sviluppo",
      credentials: { email: { label: "Email" }, password: { label: "Password", type: "password" } },
      async authorize(c) {
        const email = String(c?.email ?? "").trim().toLowerCase();
        if (!email.includes("@")) return null;
        if (devPassword && !sameSecret(String(c?.password ?? ""), devPassword)) return null;
        return prisma.user.upsert({
          where: { email },
          update: {},
          create: { email, name: email.split("@")[0], ruolo: adminEmails.includes(email) ? "ADMIN" : "TECNICO" },
        });
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  // JWT per supportare anche il login di sviluppo (Credentials)
  session: { strategy: "jwt" },
  providers,
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        const u = await prisma.user.findUnique({ where: { id: user.id } });
        token.uid = user.id;
        token.ruolo = u?.ruolo ?? "TECNICO";
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid as string;
      session.user.ruolo = (token.ruolo as "TECNICO" | "ADMIN") ?? "TECNICO";
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (user.email && adminEmails.includes(user.email.toLowerCase())) {
        await prisma.user.update({ where: { id: user.id }, data: { ruolo: "ADMIN" } });
      }
    },
    // L'adapter salva i token solo al primo collegamento: ad ogni login li aggiorniamo
    // così il worker ha sempre un refresh token valido.
    async signIn({ account }) {
      if (account?.provider !== ENTRA_ID || !account.refresh_token) return;
      await prisma.account.updateMany({
        where: { provider: ENTRA_ID, providerAccountId: account.providerAccountId },
        data: {
          access_token: account.access_token,
          refresh_token: account.refresh_token,
          expires_at: account.expires_at,
          scope: account.scope,
          id_token: account.id_token,
        },
      });
    },
  },
});

/** Utente corrente nelle pagine server; rimanda al login se non autenticato. */
export async function requireUser() {
  const s = await auth();
  if (!s?.user?.id) redirect("/login");
  return s.user;
}

/** Come requireUser, ma solo per gli amministratori. */
export async function requireAdmin() {
  const user = await requireUser();
  if (user.ruolo !== "ADMIN") redirect("/giornata");
  return user;
}
