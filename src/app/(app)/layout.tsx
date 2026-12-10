import Link from "next/link";
import { requireUser, signOut } from "@/auth";
import Tabs from "@/components/Tabs";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="top">
        <div className="wrap bar">
          <h1><Link href="/giornata">AGS · Interventi</Link></h1>
          <span className="chi">{user.name ?? user.email}</span>
          <Link className="ib" href="/impostazioni" title="Impostazioni" aria-label="Impostazioni">⚙️</Link>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button className="ib" title="Esci" aria-label="Esci">⏻</button>
          </form>
        </div>
        <div className="wrap"><Tabs admin={user.ruolo === "ADMIN"} /></div>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
