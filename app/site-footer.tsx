import mockup from "./mockup/mockup.module.css";
import { getBenTranslation } from "../lib/ben-language";
import FooterNav from "./footer-nav";

export default function SiteFooter({ language }: { language: "es-cl" | "en-uk" }) {
  const t = (key: string) => getBenTranslation(language, key);

  return (
    <footer className={`${mockup.panel} ${mockup.footer}`}>
      <div className={mockup.footerLayout}>
        <div className={mockup.footerCopy}>
          <div className={mockup.footerFacebookRow}>
            <span className={mockup.footerFacebookIcon} aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 448 512" focusable="false">
                <path fill="#1877F2" d="M400 32H48C21.5 32 0 53.5 0 80v352c0 26.5 21.5 48 48 48h137.3V327.7h-63V256h63v-54.6c0-62.1 37-96.5 93.7-96.5 27.1 0 55.5 4.8 55.5 4.8v61h-31.3c-30.8 0-40.4 19.1-40.4 38.7V256h68.8l-11 71.7h-57.8V480H400c26.5 0 48-21.5 48-48V80c0-26.5-21.5-48-48-48z"/>
              </svg>
            </span>
            <span className={mockup.footerFacebookText}>{t("followFacebook")}</span>
          </div>
          <div className={mockup.footerBottom}>
            <p className={mockup.footerResponsible}>
              <strong>{t("responsibleBetting")}</strong>
            </p>
            <p className={mockup.footerCopyright}>
              <strong>Copyright © 2026 Did Ben Play. {t("copyright")}</strong>
            </p>
            <FooterNav language={language} />
          </div>
        </div>
      </div>
    </footer>
  );
}
