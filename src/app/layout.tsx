import type { Metadata } from "next";
import { Bowlby_One, Nunito } from "next/font/google";
import "./globals.css";

const bowlby = Bowlby_One({ variable: "--font-bowlby", weight: "400", subsets: ["latin"] });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Powder Predictor",
  description: "Ontario ski hill conditions and powder forecasts powered by weather data.",
  icons: { icon: "/ChatMountainSilhouette.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${bowlby.variable} ${nunito.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
