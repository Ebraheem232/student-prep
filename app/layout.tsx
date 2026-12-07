import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Navbar from "@/components/Navbar";
import { SessionProvider } from "@/components/SessionContext";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Student Workplace Prep",
    template: "%s · Student Workplace Prep",
  },
  description:
    "Turn your free class gaps into career prep: gap-based study plans and AI workplace coaching for university students.",
  openGraph: {
    title: "Student Workplace Prep",
    description:
      "Turn your free class gaps into career prep: gap-based study plans and AI workplace coaching.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-dvh bg-background text-ink antialiased`}>
        <SessionProvider>
          <Navbar />
          {/* pb-20 keeps content clear of the fixed bottom tab bar on phones */}
          <main className="mx-auto w-full max-w-3xl px-4 py-6 pb-24 sm:px-6 md:pb-6 lg:max-w-6xl">
            {children}
          </main>
        </SessionProvider>
      </body>
    </html>
  );
}
