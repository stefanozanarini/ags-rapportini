"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/db";

const lista = (v: FormDataEntryValue | null) =>
  [...new Set(String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean))];

export async function salvaNome(fd: FormData) {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { nomeRapportini: String(fd.get("nome") ?? "").trim() || null } });
  revalidatePath("/impostazioni");
}

export async function salvaCliente(fd: FormData) {
  await requireUser();
  const id = String(fd.get("id") ?? "");
  const nome = String(fd.get("nome") ?? "").trim();
  if (!nome) return;
  const dati = {
    nome,
    emailRapportini: String(fd.get("email") ?? "").trim() || null,
    domini: lista(fd.get("domini")).map((d) => d.toLowerCase().replace(/^@/, "")),
    telefoni: lista(fd.get("telefoni")),
  };
  const c = id
    ? await prisma.cliente.update({ where: { id }, data: dati })
    : await prisma.cliente.upsert({ where: { nome }, update: dati, create: dati });

  // Sedi e progetti: aggiunge i nuovi, rimuove quelli tolti se non usati da interventi
  const sedi = lista(fd.get("sedi")), progetti = lista(fd.get("progetti"));
  await prisma.sede.deleteMany({ where: { clienteId: c.id, nome: { notIn: sedi }, interventi: { none: {} } } });
  await prisma.progetto.deleteMany({ where: { clienteId: c.id, nome: { notIn: progetti }, interventi: { none: {} } } });
  await prisma.sede.createMany({ data: sedi.map((nome) => ({ clienteId: c.id, nome })), skipDuplicates: true });
  await prisma.progetto.createMany({ data: progetti.map((nome) => ({ clienteId: c.id, nome })), skipDuplicates: true });
  revalidatePath("/impostazioni");
}

export async function salvaCategorie(fd: FormData) {
  await requireUser();
  const nomi = lista(fd.get("categorie"));
  await prisma.categoria.deleteMany({ where: { nome: { notIn: nomi }, interventi: { none: {} } } });
  for (const nome of nomi) await prisma.categoria.upsert({ where: { nome }, update: {}, create: { nome } });
  revalidatePath("/impostazioni");
}
