import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cursor Cloud Agent API Sample",
  description: "Next.js TypeScript sample for Cursor Cloud Agents API v1",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
