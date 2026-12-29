import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";
import { benFaqItems } from "../lib/faq";
import { benFaqJsonLd, benPersonJsonLd } from "../lib/json-ld";

export default function FaqPage({ language }: { language: "es-cl" | "en-uk" }) {
  const items = benFaqItems(language);
  return (
    <InnerPage language={language} jsonLd={[benPersonJsonLd(), benFaqJsonLd(items)]}>
      <h1 className={styles.pageTitle}>
        {language === "es-cl" ? "Preguntas frecuentes" : "Frequently asked questions"}
      </h1>
      <p className={styles.lead}>
        {language === "es-cl"
          ? "Respuestas rápidas sobre si jugó Ben, sus minutos y las estadísticas de cada partido."
          : "Quick answers about whether Ben played, his minutes and the stats from each match."}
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
