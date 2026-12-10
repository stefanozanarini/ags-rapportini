import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { registraErroreSync, syncM365 } from "@/lib/sync-m365";

/** Sincronizzazione immediata per l'utente corrente ("Aggiorna suggerimenti"). */
export async function POST() {
  const s = await auth();
  if (!s?.user?.id) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  try {
    return NextResponse.json(await syncM365(s.user.id));
  } catch (e) {
    await registraErroreSync(s.user.id, e);
    return NextResponse.json({ errore: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
