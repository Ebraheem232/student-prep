import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your study plan, progress and today's tasks.",
};

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
