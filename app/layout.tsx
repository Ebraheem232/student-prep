import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Navbar from "@/components/Navbar";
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

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-background text-ink antialiased`}>
        <Navbar />
        <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
