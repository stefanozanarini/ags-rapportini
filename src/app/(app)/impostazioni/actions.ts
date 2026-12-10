"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";
import { isColoreTecnico } from "@/lib/colori";

export async function salvaNome(fd: FormData) {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { nomeRapportini: String(fd.get("nome") ?? "").trim() || null } });
  revalidatePath("/impostazioni");
}

/** Colore personale nel calendario: solo tra quelli della tavolozza non usati da altri tecnici. */
export async function salvaColore(fd: FormData) {
  const user = await requireUser();
  const colore = fd.get("colore");
  if (!isColoreTecnico(colore)) redirect("/impostazioni?errore=colore#colore");
  const preso = await prisma.user.findFirst({ where: { colore, id: { not: user.id } } });
  if (preso) redirect("/impostazioni?errore=colore#colore");
  // Il vincolo unique copre il caso di due tecnici che scelgono lo stesso colore nello stesso istante
  const ok = await prisma.user.update({ where: { id: user.id }, data: { colore } }).then(() => true, () => false);
  revalidatePath("/", "layout");
  redirect(ok ? "/impostazioni?ok=colore#colore" : "/impostazioni?errore=colore#colore");
}
