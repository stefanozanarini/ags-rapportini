import Link from "next/link";
import { revalidatePath } from "next/cache";
import type { StatoRapportino } from "@prisma/client";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { includeLista } from "@/lib/interventi";
import RigaIntervento from "@/components/RigaIntervento";

const TABS: [string, StatoRapportino, string][] = [
  ["da", "DA_INVIARE", "Da inviare"],
  ["inviati", "INVIATO", "Inviati"],
  ["chiusi", "CHIUSO", "Chiusi"],
];

async function chiudiSenzaFirma(fd: FormData) {
  "use server";
  const user = await requireUser();
  const id = String(fd.get("id"));
  await prisma.intervento.updateMany({
    where: { id, stato: "DA_INVIARE", ...(user.ruolo === "ADMIN" ? {} : { userId: user.id }) },
    data: { stato: "CHIUSO", chiusoIl: new Date() },
  });
  revalidatePath("/rapportini");
}

export default async function Rapportini({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const user = await requireUser();
  const { t } = await searchParams;
  const [, stato] = TABS.find((x) => x[0] === t) ?? TABS[0];
  const admin = user.ruolo === "ADMIN";

  const righe = await prisma.intervento.findMany({
    where: { stato, ...(admin ? {} : { userId: user.id }) },
    include: includeLista,
    orderBy: [{ data: "desc" }, { ordine: "asc" }],
    take: 300,
  });

  return (
    <>
      <h2 className="h2">Rapportini</h2>
      <nav className="subtabs">
        {TABS.map(([k, s, lab]) => (
          <Link key={k} href={`/rapportini?t=${k}`} aria-current={s === stato ? "page" : undefined}>{lab}</Link>
        ))}
      </nav>
      {righe.length === 0 && <p className="mut">Nessun rapportino in questa sezione.</p>}
      <div className="tbl">
        {righe.map((r) => (
          <RigaIntervento key={r.id} r={r} tecnico={admin} azioni={stato === "DA_INVIARE" && (
            <form action={chiudiSenzaFirma}>
              <input type="hidden" name="id" value={r.id} />
              <button className="btn sm" title="Archivia senza inviare nulla al cliente">Chiudi senza firma</button>
            </form>
          )} />
        ))}
      </div>
    </>
  );
}
