import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.shreyasparat.com"),
  title: "Shreyas Parat",
  description:
    "Designer, engineer, and problem solver in Los Angeles. Mechanical engineer turned product builder: GM patents, shipped iOS apps, and tools for Toyota, Fender and more.",
  openGraph: {
    title: "Shreyas Parat",
    description: "Designer, engineer, and problem solver in Los Angeles. Seven shipped and in-progress products in a 3D meadow.",
    type: "website",
    url: "/",
    siteName: "Shreyas Parat",
  },
  twitter: {
    card: "summary_large_image",
    title: "Shreyas Parat",
    description: "Designer, engineer, and problem solver in Los Angeles. Seven shipped and in-progress products in a 3D meadow.",
  },
};

// Structured data so search engines and recruiter tools read the job title.
const personLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Shreyas Parat",
  jobTitle: "Design Engineer",
  url: "https://www.shreyasparat.com",
  email: "mailto:shreyas.parat@gmail.com",
  address: { "@type": "PostalAddress", addressLocality: "Los Angeles", addressRegion: "CA" },
  alumniOf: "University of Michigan",
  sameAs: ["https://www.linkedin.com/in/shreyasparat"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // makes env(safe-area-inset-*) real, so the pills clear the home indicator
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Lilita+One&family=Pacifico&display=swap"
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
