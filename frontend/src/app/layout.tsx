import type { Metadata } from "next";
import { Nunito_Sans, Quicksand } from "next/font/google";
import "./globals.css";

const quicksand = Quicksand({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-quicksand",
});

const nunito = Nunito_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-nunito",
});

export const metadata: Metadata = {
  title: "SiBook — Digital Reading Habit Builder",
  description:
    "Reading companion berbasis Computer Vision untuk membangun kebiasaan membaca yang konsisten, terukur, dan bermakna.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${quicksand.variable} ${nunito.variable}`}>
      <body className="min-h-screen antialiased bg-[#f7f9fc] text-[#121c28]">
        {children}
      </body>
    </html>
  );
}
