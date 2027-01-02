import Image from "next/image";
import Link from "next/link";
import { LanguageToggle } from "./language";
import { getBenTranslation, type LanguageCode } from "../lib/ben-language";
import styles from "./mockup/mockup.module.css";

export default function BenSiteHeader({
  language,
  latestPlayed,
  titleAsHomeLink = false
}: {
  language: LanguageCode;
  latestPlayed: boolean | null;
  titleAsHomeLink?: boolean;
}) {
  const title =
    language === "es-cl" ? (
      <>
        ¿JUGÓ <span>BEN</span>?
      </>
    ) : (
      <>
        DID <span>BEN</span> PLAY?
      </>
    );
  const homeHref = language === "en-uk" ? "/en-uk" : "/";
  const yesLabel = language === "es-cl" ? getBenTranslation(language, "yes") : "YES";
  const noLabel = language === "es-cl" ? getBenTranslation(language, "no") : "NO";

  return (
    <header className={styles.siteHeader}>
      {titleAsHomeLink ? (
        <p className={styles.brandTitle}>
          <Link className={styles.brandHomeLink} href={homeHref}>
            {title}
          </Link>
        </p>
      ) : (
        <h1 className={styles.brandTitle}>{title}</h1>
      )}
      <LanguageToggle />
      {latestPlayed !== null && (
        <div className={styles.playerHeaderStatus}>
          <Image
            className={styles.playerImage}
            src={latestPlayed ? "/ben-happy.png" : "/ben-serious.png"}
            alt={
              language === "es-cl"
                ? (latestPlayed ? "Ben Brereton Díaz feliz" : "Ben Brereton Díaz serio")
                : (latestPlayed ? "Happy Ben Brereton Díaz" : "Serious Ben Brereton Díaz")
            }
            width={126}
            height={126}
            preload
          />
          <div className={latestPlayed ? styles.answerPillYes : styles.answerPillNo}>
            {latestPlayed ? yesLabel : noLabel}
          </div>
        </div>
      )}
    </header>
  );
}
