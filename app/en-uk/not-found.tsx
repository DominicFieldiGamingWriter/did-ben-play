import type { Metadata } from "next";
import NotFoundPage from "../not-found-page";

export const metadata: Metadata = {
  title: "Page not found | Did Ben Play",
  robots: { index: false, follow: false }
};

export default function EnglishNotFound() {
  return <NotFoundPage language="en-uk" />;
}
