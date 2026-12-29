"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { benLanguagePaths } from "../lib/seo";
import { benSiteNavLabels } from "../lib/site-nav-labels";
import mockup from "./mockup/mockup.module.css";

function normalisePath(path: string): string {
  const clean = path.replace(/\/+$/, "");
  return clean || "/";
}

export default function FooterNav({ language }: { language: "es-cl" | "en-uk" }) {
  const pathname = normalisePath(usePathname() || "/");
  const paths = benLanguagePaths(language);
  const labels = benSiteNavLabels(language);
  const homeHref = normalisePath(paths.home);

  const links = [
    { href: paths.home, label: labels.home },
    { href: paths.matches, label: labels.matches },
    { href: paths.stats, label: labels.stats },
    { href: paths.faq, label: labels.faq },
    { href: paths.about, label: labels.about },
    { href: paths.privacy, label: labels.privacy }
  ].filter((link) => {
    const href = normalisePath(link.href);
    return href === homeHref || href !== pathname;
  });

  if (links.length === 0) return null;

  function handleHomeClick(event: MouseEvent<HTMLAnchorElement>) {
    if (pathname !== homeHref) return;
    event.preventDefault();
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }

  return (
    <nav
      className={mockup.footerNav}
      aria-label={language === "es-cl" ? "Enlaces del sitio" : "Site pages"}
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          onClick={normalisePath(link.href) === homeHref ? handleHomeClick : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
