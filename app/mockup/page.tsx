import type { Metadata } from "next";
import LifecyclePreview from "./lifecycle-preview";

export const metadata: Metadata = {
  title: "Match Lifecycle Mock-up | Did Ben Play?",
  description: "Interactive design preview of the proposed match lifecycle for Did Ben Play.",
  robots: {
    index: false,
    follow: false
  }
};

export default function MockupPage() {
  return <LifecyclePreview />;
}
