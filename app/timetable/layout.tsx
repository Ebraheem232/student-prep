import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your timetable",
  description: "Mark your classes and commitments to find your free gaps.",
};

export default function TimetableLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
