import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Get started",
  description: "Tell us about you and your target role.",
};

export default function OnboardingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
