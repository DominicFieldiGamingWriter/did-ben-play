import InnerPage from "./inner-page";
import styles from "./seo-pages.module.css";

export default function PrivacyPage({ language }: { language: "es-cl" | "en-uk" }) {
  if (language === "es-cl") {
    return (
      <InnerPage language={language}>
        <h1 className={styles.pageTitle}>Privacidad</h1>
        <div className={styles.prose}>
          <p>
            Did Ben Play es un sitio informativo sobre las apariciones de Ben Brereton Díaz. No pide cuentas de usuario ni datos de pago.
          </p>
          <p>
            El sitio usa Google Analytics para medir visitas de forma agregada. El hosting es Vercel. Los datos de partidos se consultan desde un caché en Supabase.
          </p>
          <p>
            Algunas páginas muestran cuotas y enlaces a sitios de terceros. Esos sitios tienen sus propias políticas. No uses esos enlaces si las apuestas no son legales en tu país o si no tienes la edad legal.
          </p>
          <p>
            Si tienes una consulta sobre privacidad, usa los canales públicos del sitio, incluida la página de Facebook de Did Ben Play.
          </p>
        </div>
      </InnerPage>
    );
  }

  return (
    <InnerPage language={language}>
      <h1 className={styles.pageTitle}>Privacy</h1>
      <div className={styles.prose}>
        <p>
          Did Ben Play is an information site about Ben Brereton Díaz appearances. It does not ask for user accounts or payment details.
        </p>
        <p>
          The site uses Google Analytics to measure visits in aggregate. Hosting is provided by Vercel. Match data is read from a Supabase cache.
        </p>
        <p>
          Some pages show odds and links to third-party sites. Those sites have their own policies. Do not use those links if betting is not legal where you are, or if you are under the legal age.
        </p>
        <p>
          For privacy questions, use the site&apos;s public channels, including the Did Ben Play Facebook page.
        </p>
      </div>
    </InnerPage>
  );
}
