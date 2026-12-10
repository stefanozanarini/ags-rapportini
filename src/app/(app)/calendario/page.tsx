import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { assegnaColori } from "@/lib/colori";
import Calendario from "./Calendario";

export default async function CalendarioPage() {
  const user = await requireUser();
  await assegnaColori(prisma);
  const tecnici = await prisma.user.findMany({ select: { id: true, name: true, email: true, colore: true }, orderBy: { name: "asc" } });
  return (
    <div className="largo">
      <h2 className="h2">Calendario interventi</h2>
      <Calendario
        io={user.id}
        tecnici={tecnici.map((t) => ({ id: t.id, nome: t.name ?? t.email ?? t.id, colore: t.colore }))}
      />
    </div>
  );
}
