import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "resume-autopilot",
  description: "Type a role, get a tailored one-page PDF resume.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
