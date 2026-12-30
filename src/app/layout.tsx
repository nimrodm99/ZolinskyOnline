import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-heebo",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://zolinsky.app";

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "זולינסקי | השוואת סלי קניות בישראל — פרטי, מהיר וללא הרשמה",
  description:
    "השוו סלי קניות בין שופרסל, ויקטורי, רמי לוי, קרפור וחצי חינם בשניות מתוך נתוני שקיפות חוק המזון. הרשימות נשמרות רק על המכשיר שלכם, ללא הרשמה וללא עלות AI, כולל דוח PDF ופרומפט מוכן לסוכן AI.",
  applicationName: "זולינסקי",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "זולינסקי",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16.png", type: "image/png", sizes: "16x16" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "he_IL",
    title: "זולינסקי | השוואת סלי קניות בין רשתות שיווק בישראל",
    description:
      "השוואה סופר-מהירה ומהירה מנתוני שקיפות חוק המזון. פרטיות מלאה על המכשיר, דוח PDF ופרומפט מוכן לסוכן AI.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "זולינסקי" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="he" dir="rtl" className={heebo.variable}>
      <body className="font-[family-name:var(--font-heebo)] antialiased bg-slate-50 text-slate-900 min-h-screen overflow-x-hidden">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
