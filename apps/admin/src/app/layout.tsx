import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chalte Admin",
  description: "Operations dashboard for Chalte.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
