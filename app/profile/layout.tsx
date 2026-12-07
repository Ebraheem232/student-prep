import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Profile",
  description: "Edit your profile and study preferences.",
};

export default function ProfileLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
