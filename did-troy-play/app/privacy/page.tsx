import type { Metadata } from "next";
import InnerPage from "../inner-page";
import styles from "../seo-pages.module.css";
import { staticTroyMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = staticTroyMetadata("privacy");

export default function PrivacyPage() {
  return (
    <InnerPage>
      <h1 className={styles.pageTitle}>Privacy</h1>
      <div className={styles.prose}>
        <p>
          Did Troy Play is an information site about Troy Parrott appearances. It does not ask for user accounts or payment details.
        </p>
        <p>
          The site can use Google Analytics to measure visits in aggregate when a measurement ID is configured. Hosting is provided by Vercel. Match data is read from a Supabase cache.
        </p>
        <p>
          Some pages show odds and links to third-party sites. Those sites have their own policies. Do not use those links if betting is not legal where you are, or if you are under the legal age.
        </p>
        <p>
          For privacy questions, use the site&apos;s public channels, including the Did Troy Play Facebook page.
        </p>
      </div>
    </InnerPage>
  );
}
