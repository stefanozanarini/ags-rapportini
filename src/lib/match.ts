// Riconoscimento del cliente a partire da email o numero di telefono della controparte.

type ClienteChiavi = { id: string; domini: string[]; telefoni: string[] };

export const dominio = (email: string) => email.split("@")[1]?.trim().toLowerCase() ?? "";

/** Ultime 9 cifre: ignora prefissi internazionali e formattazione. */
export const normTel = (t: string) => t.replace(/\D/g, "").slice(-9);

export function creaMatcher(clienti: ClienteChiavi[]) {
  const perDominio = new Map<string, string>();
  const perTel = new Map<string, string>();
  for (const c of clienti) {
    c.domini.forEach((d) => d && perDominio.set(d.trim().toLowerCase().replace(/^@/, ""), c.id));
    c.telefoni.forEach((t) => normTel(t) && perTel.set(normTel(t), c.id));
  }
  return (controparte?: string | null): string | null => {
    if (!controparte) return null;
    if (controparte.includes("@")) {
      const d = dominio(controparte);
      // Accetta anche sottodomini (mail.acme.it → acme.it)
      for (let x = d; x.includes("."); x = x.slice(x.indexOf(".") + 1)) {
        const id = perDominio.get(x);
        if (id) return id;
      }
      return null;
    }
    return perTel.get(normTel(controparte)) ?? null;
  };
}
