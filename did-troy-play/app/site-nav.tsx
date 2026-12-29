import Link from "next/link";
import styles from "./seo-pages.module.css";

export default function SiteNav() {
  return (
    <nav className={styles.nav} aria-label="Site sections">
      <Link href="/">Home</Link>
      <Link href="/matches">Matches</Link>
      <Link href="/stats">Season stats</Link>
      <Link href="/faq">FAQ</Link>
      <Link href="/about">About Troy</Link>
      <Link href="/privacy">Privacy</Link>
    </nav>
  );
}
