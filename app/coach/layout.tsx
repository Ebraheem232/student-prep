import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Coach",
  description: "Practise workplace scenarios and get scored feedback.",
};

export default function CoachLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
