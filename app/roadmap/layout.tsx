import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Roadmap",
  description: "Your 4-week study plan week by week.",
};

export default function RoadmapLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
