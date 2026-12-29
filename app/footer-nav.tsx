"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { benLanguagePaths } from "../lib/seo";
import mockup from "./mockup/mockup.module.css";

function normalisePath(path: string): string {
  const clean = path.replace(/\/+$/, "");
  return clean || "/";
}

export default function FooterNav({ language }: { language: "es-cl" | "en-uk" }) {
  const pathname = normalisePath(usePathname() || "/");
  const paths = benLanguagePaths(language);
  const labels =
    language === "es-cl"
      ? {
          home: "Inicio",
          matches: "Partidos",
          stats: "Estadísticas",
          faq: "Preguntas",
          about: "Sobre Ben",
          privacy: "Privacidad"
        }
      : {
          home: "Home",
          matches: "Matches",
          stats: "Season stats",
          faq: "FAQ",
          about: "About Ben",
          privacy: "Privacy"
        };

  const links = [
    { href: paths.home, label: labels.home },
    { href: paths.matches, label: labels.matches },
    { href: paths.stats, label: labels.stats },
    { href: paths.faq, label: labels.faq },
    { href: paths.about, label: labels.about },
    { href: paths.privacy, label: labels.privacy }
  ].filter((link) => normalisePath(link.href) !== pathname);

  if (links.length === 0) return null;

  return (
    <nav
      className={mockup.footerNav}
      aria-label={language === "es-cl" ? "Enlaces del sitio" : "Site pages"}
    >
      {links.map((link) => (
        <Link key={link.href} href={link.href}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
