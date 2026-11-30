import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const pretendard = localFont({
  src: './fonts/PretendardVariable.woff2',
  weight: '45 920'
});

const description = 'Hype에서 아이디어를 영상으로 만들어 보세요.';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3003'
  ),
  title: 'Hype',
  description,
  applicationName: 'Hype',
  openGraph: {
    title: 'Hype',
    description,
    siteName: 'Hype',
    type: 'website',
    locale: 'ko_KR'
  },
  twitter: { card: 'summary_large_image' }
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={`${pretendard.className} h-full antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <main className="relative min-w-0 flex-1 bg-[#05080d]">{children}</main>
      </body>
    </html>
  );
}
