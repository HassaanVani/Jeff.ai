import type { Metadata } from "next";
import "./globals.css";
import SiteFooter from "./components/SiteFooter";

export const metadata: Metadata = {
  title: "JEFF - Joint Exam Forecasting Framework",
  description: "Upload your course materials and receive AI-generated practice exams that match your instructor's style.",
  keywords: ["study", "exam", "AI", "practice test", "education"],
  icons: {
    icon: "/logo_indigo_sq.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
