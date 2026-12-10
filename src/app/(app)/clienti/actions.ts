"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/auth";
import { prisma } from "@/lib/db";

const lista = (v: FormDataEntryValue | null) =>
  [...new Set(String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean))];

export async function salvaCliente(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const nome = String(fd.get("nome") ?? "").trim();
  if (!nome) return;
  const doppio = await prisma.cliente.findUnique({ where: { nome } });
  if (doppio && doppio.id !== id) redirect(`/clienti?errore=${encodeURIComponent(`Esiste già un cliente "${nome}"`)}`);

  const dati = {
    nome,
    emailRapportini: String(fd.get("email") ?? "").trim() || null,
    domini: lista(fd.get("domini")).map((d) => d.toLowerCase().replace(/^@/, "")),
    telefoni: lista(fd.get("telefoni")),
    attivo: !id || fd.get("attivo") === "on",
  };
  const c = id ? await prisma.cliente.update({ where: { id }, data: dati }) : await prisma.cliente.create({ data: dati });

  // Sedi, progetti e categorie: aggiunge i nuovi, rimuove quelli tolti se non usati da interventi
  const sedi = lista(fd.get("sedi")), progetti = lista(fd.get("progetti")), categorie = lista(fd.get("categorie"));
  await prisma.sede.deleteMany({ where: { clienteId: c.id, nome: { notIn: sedi }, interventi: { none: {} } } });
  await prisma.progetto.deleteMany({ where: { clienteId: c.id, nome: { notIn: progetti }, interventi: { none: {} } } });
  await prisma.categoria.deleteMany({ where: { clienteId: c.id, nome: { notIn: categorie }, interventi: { none: {} } } });
  await prisma.sede.createMany({ data: sedi.map((nome) => ({ clienteId: c.id, nome })), skipDuplicates: true });
  await prisma.progetto.createMany({ data: progetti.map((nome) => ({ clienteId: c.id, nome })), skipDuplicates: true });
  await prisma.categoria.createMany({ data: categorie.map((nome) => ({ clienteId: c.id, nome })), skipDuplicates: true });
  revalidatePath("/", "layout");
  redirect(`/clienti?ok=${encodeURIComponent(id ? `Cliente "${nome}" salvato` : `Cliente "${nome}" aggiunto`)}#c-${c.id}`);
}
