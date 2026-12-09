import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: ";Unperfect",
  description: "A slop clone of an AI live shopping demo, not of a product.",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: ";Unperfect" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
