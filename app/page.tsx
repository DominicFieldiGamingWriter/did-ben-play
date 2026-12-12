import type { Metadata } from "next";
import BenPlayPage from "./ben-play-page";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const title = "¿JUGÓ BEN BRERETON DÍAZ?";
const description = "¿Jugó Ben Brereton Díaz en su último partido por el club o por la Roja? Mira si Big Ben partió de titular, se quedó en la banca, metió un gol o dio una asistencia la última vez.";
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/", languages: { "es-CL": "/", "en-GB": "/en-uk/", "x-default": "/" } },
  openGraph: { title, description, locale: "es_CL", type: "website" },
  twitter: { card: "summary_large_image", title, description }
};
export default function SpanishHomePage() {
  return <BenPlayPage initialLanguage="es-cl" />;
}
