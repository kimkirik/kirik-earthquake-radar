import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "지진 레이더",
  description:
    "전 세계 주요 지진·홍수·산불·화산과 출처 기반 재난 상황보고서를 한눈에 확인하는 공개 정보 서비스",
  icons: {
    icon: "/quake-icon.svg",
    shortcut: "/quake-icon.svg",
    apple: "/quake-icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
