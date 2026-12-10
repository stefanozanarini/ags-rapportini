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

export async function salvaCategorie(fd: FormData) {
  await requireUser();
  const nomi = lista(fd.get("categorie"));
  await prisma.categoria.deleteMany({ where: { nome: { notIn: nomi }, interventi: { none: {} } } });
  for (const nome of nomi) await prisma.categoria.upsert({ where: { nome }, update: {}, create: { nome } });
  revalidatePath("/impostazioni");
}
