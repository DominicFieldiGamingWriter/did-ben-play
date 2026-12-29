import type { ReactNode } from "react";
import Link from "next/link";
import SiteNav from "./site-nav";
import mockup from "./mockup/mockup.module.css";
import styles from "./seo-pages.module.css";
import { jsonLdScript } from "../lib/json-ld";

export default function InnerPage({
  jsonLd,
  children
}: {
  jsonLd?: unknown[];
  children: ReactNode;
}) {
  return (
    <main className={mockup.root} lang="en-IE">
      <div className={mockup.shell}>
        {jsonLd?.map((item, index) => (
          <script
            key={index}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: jsonLdScript(item) }}
          />
        ))}
        <header className={mockup.siteHeader}>
          <p className={mockup.brandTitle}>
            DID <span>TROY</span> PLAY?
          </p>
        </header>
        <SiteNav />
        <section className={mockup.panel}>{children}</section>
        <p className={styles.meta}>
          <Link href="/">Back to the latest result</Link>
        </p>
      </div>
    </main>
  );
}
