// Worker di sincronizzazione: ogni SYNC_INTERVAL_MIN minuti legge Microsoft 365
// per tutti gli utenti che hanno collegato l'account.
import { prisma } from "../src/lib/db";
import { registraErroreSync, syncM365 } from "../src/lib/sync-m365";

const intervallo = Number(process.env.SYNC_INTERVAL_MIN ?? 10) * 60_000;

async function giro() {
  const utenti = await prisma.account.findMany({
    where: { provider: "microsoft-entra-id", refresh_token: { not: null } },
    select: { userId: true },
  });
  for (const { userId } of utenti) {
    try {
      const r = await syncM365(userId);
      console.log(new Date().toISOString(), userId, r);
    } catch (e) {
      console.error(new Date().toISOString(), userId, e);
      await registraErroreSync(userId, e);
    }
  }
}

async function main() {
  console.log(`Worker avviato, sincronizzazione ogni ${intervallo / 60_000} min`);
  for (;;) {
    await giro().catch((e) => console.error("Giro di sincronizzazione fallito", e));
    await new Promise((r) => setTimeout(r, intervallo));
  }
}

main();
