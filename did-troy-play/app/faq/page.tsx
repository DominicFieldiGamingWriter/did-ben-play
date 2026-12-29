import type { Metadata } from "next";
import InnerPage from "../inner-page";
import styles from "../seo-pages.module.css";
import { troyFaqItems } from "../../lib/faq";
import { troyFaqJsonLd, troyPersonJsonLd } from "../../lib/json-ld";
import { staticTroyMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = staticTroyMetadata("faq");

export default function FaqPage() {
  const items = troyFaqItems();
  return (
    <InnerPage jsonLd={[troyPersonJsonLd(), troyFaqJsonLd(items)]}>
      <h1 className={styles.pageTitle}>Frequently asked questions</h1>
      <p className={styles.lead}>
        Quick answers about whether Troy played, his minutes and the stats from each match.
      </p>
      {items.map((item) => (
        <article className={styles.faqItem} key={item.question}>
          <h2>{item.question}</h2>
          <p>{item.answer}</p>
        </article>
      ))}
    </InnerPage>
  );
}
