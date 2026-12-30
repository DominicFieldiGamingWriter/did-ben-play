import type { Metadata } from "next";
import { headers } from "next/headers";
import NotFoundPage from "./not-found-page";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const english = requestHeaders.get("x-ben-language") === "en-GB";

  return {
    title: english ? "Page not found | Did Ben Play" : "Página no encontrada | Did Ben Play",
    robots: { index: false, follow: false }
  };
}

export default async function NotFound() {
  const requestHeaders = await headers();
  const language = requestHeaders.get("x-ben-language") === "en-GB" ? "en-uk" : "es-cl";
  return <NotFoundPage language={language} />;
}
