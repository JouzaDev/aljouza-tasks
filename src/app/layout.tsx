import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "إدارة مهام الجوزاء",
  description: "نظام إدارة مهام فائق السرعة والبساطة لفريق منصة الجوزاء",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&display=swap"
        />
      </head>
      {/* 
        خلفية خارجية تبرز الإطار المحيط: مسافة 5 بكسل من حواف الشاشة وحواف دائرية للموقع كاملاً 
      */}
      <body className="min-h-screen bg-[#eaedf3] text-[#18181c] p-[5px] box-border antialiased font-sans print:p-0 print:bg-white">
        <div className="min-h-[calc(100vh-10px)] rounded-[22px] bg-[#f8fafd] border border-[#d6dde8] overflow-x-hidden flex flex-col shadow-xs print:min-h-0 print:rounded-none print:border-0 print:bg-white print:shadow-none print:overflow-visible">
          {children}
        </div>
      </body>
    </html>
  );
}
