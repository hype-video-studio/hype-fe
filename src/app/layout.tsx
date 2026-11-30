import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { SiteHeader } from '@/components/site-header';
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
    locale: 'ko_KR',
    images: [{ url: '/opengraph-image.jpg', width: 1200, height: 630 }]
  },
  twitter: { card: 'summary_large_image', images: '/opengraph-image.jpg' },
  icons: {
    apple: { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }
  }
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="ko"
      className={`${pretendard.className} h-full antialiased scheme-dark`}
    >
      <body className="flex h-dvh flex-col overflow-hidden bg-background text-foreground [&_code]:[font-family:inherit]">
        <SiteHeader />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-outer p-3">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain rounded-[12px] bg-[#17171c] px-4 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] [scrollbar-color:rgb(216_223_237_/_30%)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] sm:px-5 sm:pt-10 sm:pb-[max(40px,env(safe-area-inset-bottom))]">
            <div className="relative flex min-w-0 flex-1 flex-col">
              {children}
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
