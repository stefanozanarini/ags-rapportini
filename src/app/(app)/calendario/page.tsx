import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import Calendario from "./Calendario";

export default async function CalendarioPage() {
  const user = await requireUser();
  const tecnici = user.ruolo === "ADMIN"
    ? await prisma.user.findMany({ select: { id: true, name: true, email: true }, orderBy: { name: "asc" } })
    : [];
  return (
    <>
      <h2 className="h2">Calendario interventi</h2>
      <Calendario
        admin={user.ruolo === "ADMIN"}
        io={user.id}
        tecnici={tecnici.map((t) => ({ id: t.id, nome: t.name ?? t.email ?? t.id }))}
      />
    </>
  );
}
