import tailwindcss from '@tailwindcss/vite';

const privatePage = { headers: { 'cache-control': 'private, no-store' } };
const description = 'Hype에서 아이디어를 영상으로 만들어 보세요.';

export default defineNuxtConfig({
  modules: ['@pinia/nuxt'],
  compatibilityDate: '2026-12-09',
  typescript: {
    tsConfig: { compilerOptions: { noUncheckedIndexedAccess: false } }
  },
  runtimeConfig: {
    public: {
      appUrl: 'http://localhost:3003',
      apiBaseUrl: 'http://localhost:8080'
    }
  },
  routeRules: {
    '/': privatePage,
    '/edit': privatePage,
    '/flow/**': privatePage,
    '/api/**': privatePage
  },
  devtools: { enabled: false },
  css: ['~/assets/globals.css'],
  vite: {
    plugins: [tailwindcss()],
    // Use the same sRGB and Lab fallbacks as the original stylesheet.
    build: { cssMinify: 'lightningcss', cssTarget: 'chrome100' }
  },
  app: {
    head: {
      viewport:
        'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content',
      htmlAttrs: {
        lang: 'ko',
        class: 'h-full font-sans antialiased scheme-dark'
      },
      bodyAttrs: {
        class:
          'flex h-dvh flex-col overflow-hidden bg-background text-foreground [&_code]:[font-family:inherit]'
      },
      title: 'Hype',
      meta: [
        {
          name: 'description',
          content: description
        },
        { name: 'application-name', content: 'Hype' },
        { property: 'og:title', content: 'Hype' },
        {
          property: 'og:description',
          content: description
        },
        { property: 'og:site_name', content: 'Hype' },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'ko_KR' },
        { property: 'og:image:type', content: 'image/jpeg' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { name: 'twitter:title', content: 'Hype' },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image:type', content: 'image/jpeg' },
        { name: 'twitter:image:width', content: '1200' },
        { name: 'twitter:image:height', content: '630' },
        { name: 'twitter:card', content: 'summary_large_image' }
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/apple-icon.png' }
      ]
    }
  }
});
