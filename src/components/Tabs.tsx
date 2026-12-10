"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/giornata", "Giornata", "📝"],
  ["/calendario", "Calendario", "📅"],
  ["/storico", "Storico", "🗂️"],
  ["/rapportini", "Rapportini", "✉️"],
  ["/report", "Report", "📊"],
] as const;
const ADMIN = [["/clienti", "Clienti", "🏢"]] as const;

export default function Tabs({ admin }: { admin: boolean }) {
  const p = usePathname();
  return (
    <nav className="tabs" aria-label="Sezioni">
      {[...TABS, ...(admin ? ADMIN : [])].map(([href, lab, ic]) => (
        <Link key={href} href={href} aria-current={p.startsWith(href) ? "page" : undefined}>
          <span aria-hidden>{ic}</span>
          {lab}
        </Link>
      ))}
    </nav>
  );
}
