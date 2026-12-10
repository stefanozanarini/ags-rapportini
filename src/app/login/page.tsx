import { redirect } from "next/navigation";
import { auth, devLogin, ENTRA_ID, entraConfigured, signIn } from "@/auth";

export default async function Login() {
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
        {devLogin && (
          <form
            action={async (fd: FormData) => {
              "use server";
              await signIn("dev", { email: fd.get("email"), redirectTo: "/giornata" });
            }}
            className="row"
          >
            <input className="in" name="email" type="email" required placeholder="email (accesso di sviluppo)" style={{ flex: 1 }} />
            <button className="btn">Entra</button>
          </form>
        )}
      </div>
    </div>
  );
}
