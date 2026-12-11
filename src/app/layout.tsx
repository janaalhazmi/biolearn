import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { getLocale } from "@/lib/i18n/server";
import { I18nProvider } from "@/components/i18n/provider";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], weight: ["500", "600", "700"] });
const plexArabic = IBM_Plex_Sans_Arabic({ variable: "--font-plex-arabic", subsets: ["arabic"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "BioLearn — AI-powered university study platform", template: "%s · BioLearn" },
  description: "Study every lecture, listen to explanations, practise with exam-grade questions and track your academic readiness.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#060b0a" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} suppressHydrationWarning className={cn("h-full", inter.variable, fraunces.variable, plexArabic.variable)}>
      <body className="min-h-full">
        <I18nProvider locale={locale}>
          <ThemeProvider>
            {children}
            <Toaster richColors position="top-center" dir={locale === "ar" ? "rtl" : "ltr"} />
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
