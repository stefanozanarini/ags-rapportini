"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/giornata", "Giornata", "📝"],
  ["/calendario", "Calendario", "📅"],
  ["/storico", "Storico", "🗂️"],
  ["/rapportini", "Rapportini", "✉️"],
] as const;

export default function Tabs() {
  const p = usePathname();
  return (
    <nav className="tabs" aria-label="Sezioni">
      {TABS.map(([href, lab, ic]) => (
        <Link key={href} href={href} aria-current={p.startsWith(href) ? "page" : undefined}>
          <span aria-hidden>{ic}</span>
          {lab}
        </Link>
      ))}
    </nav>
  );
}
