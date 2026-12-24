"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Desenhos próprios, só com linhas, em 24x24. */
const ITEMS = [
  { href: "/time", label: "Time", icon: "M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0Z" },
  { href: "/pontos", label: "Pontos", icon: "M4 6h16M4 12h10M4 18h6M16 17l2 2 4-5" },
  { href: "/ranking", label: "Ranking", icon: "M3 20v-7h6v7M9 20V5h6v15M15 20V10h6v10M2 20h20" },
  {
    href: "/ligas",
    label: "Ligas",
    icon: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M17 14c3 0 4 2 4 6",
  },
  { href: "/perfil", label: "Perfil", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-5 3-7 8-7s8 2 8 7" },
] as const;

/** Menu do jogo: embaixo no celular, no topo em telas largas. Só aparece nas páginas dele. */
export function GameNav() {
  const pathname = usePathname();
  if (!ITEMS.some((item) => item.href === pathname)) return null;

  return (
    <nav className="menu" aria-label="Jogo">
      <ul>
        {ITEMS.map(({ href, label, icon }) => (
          <li key={href}>
            <Link href={href} aria-current={href === pathname ? "page" : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
