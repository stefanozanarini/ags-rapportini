import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { auth, devLogin, devPassword, ENTRA_ID, entraConfigured, signIn } from "@/auth";

export default async function Login({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  const { errore } = await searchParams;
  if ((await auth())?.user) redirect("/giornata");
  return (
    <div className="wrap">
      <div className="login card">
        <h1 className="h2">AGS · Interventi</h1>
        <p className="mut">Accedi con il tuo account aziendale: l&apos;app leggerà mail e calendario per suggerirti gli interventi della giornata.</p>
        {entraConfigured && (
          <form action={async () => { "use server"; await signIn(ENTRA_ID, { redirectTo: "/giornata" }); }}>
            <button className="btn pri" style={{ width: "100%" }}>Accedi con Microsoft 365</button>
          </form>
        )}
        {!entraConfigured && <p className="err small">Login Microsoft non configurato (variabili AUTH_MICROSOFT_ENTRA_ID_*).</p>}
        {errore && <p className="err small">Accesso non riuscito: controlla email e password.</p>}
        {devLogin && (
          <form
            action={async (fd: FormData) => {
              "use server";
              try {
                await signIn("dev", { email: fd.get("email"), password: fd.get("password"), redirectTo: "/giornata" });
              } catch (e) {
                if (e instanceof AuthError) redirect("/login?errore=1");
                throw e;
              }
            }}
            className="row"
          >
            <input className="in" name="email" type="email" required placeholder="email (accesso di prova)" style={{ flex: 1 }} />
            {devPassword && <input className="in" name="password" type="password" required placeholder="password di prova" style={{ flex: 1 }} />}
            <button className="btn">Entra</button>
          </form>
        )}
      </div>
    </div>
  );
}
