import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Social Hub | MadCraves",
  description: "Manage every client, brand and social channel from one workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}