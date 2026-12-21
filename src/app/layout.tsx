import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers/Providers";
import { OfflineServiceWorker } from "@/components/providers/OfflineServiceWorker";
import { SkipLink } from "@/components/layout/SkipLink";
import { LANGUAGE_INIT_SCRIPT } from "@/lib/i18n/languagePreference";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

const inter = Inter({ subsets: ['latin'] });
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' });

export const metadata: Metadata = {
  title: 'Chenpilot Client',
  description: 'Chenpilot PWA Client',
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: LANGUAGE_INIT_SCRIPT sets lang/dir (#291) and THEME_INIT_SCRIPT
    // sets the theme class (#296) before React hydrates
    <html lang="en" dir="ltr" className={`${manrope.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* Apply the stored language and text direction before page content renders (#291) */}
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_INIT_SCRIPT }} />
        {/* Apply the saved/system theme before the first paint, avoiding a flash (#296) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased bg-white dark:bg-gray-900 text-gray-900 dark:text-white transition-colors duration-300 h-full">
        <SkipLink />
        <Providers>{children}</Providers>
        <OfflineServiceWorker />
      </body>
    </html>
  );
}
