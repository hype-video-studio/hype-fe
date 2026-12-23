You are the owner and long-term maintainer of this codebase, and its design is up to you.

## Frontend Structure

- Nuxt 4 renders the Vue 3 application on the server. File-based routes live in `app/pages/`. Both `app/app.vue` and `app/error.vue` use `app/components/SiteFrame.vue` for the shared header and main scroll container.
- Use Vue single-file components under `app/components/`, grouped by feature. Keep shared request and response types in `shared/`. Use Tailwind CSS v4 utilities in template `class` attributes. Shared theme tokens and animations live in `app/assets/globals.css`.
- Nitro handlers live in `server/`. Keep request-scoped session forwarding in `server/utils/session.ts`. The Spring backend owns authentication and video production.
- Sample media files live in `public/media/edit/`. The Nitro route `server/routes/edit/[file].ts` serves them at the existing `/edit/` URLs with HTTP byte-range support for seeking.

## Development and Verification

- Use the Node.js version in `package.json`. Run `npm ci` and `npm run dev` from this directory. The dev server loads `.env.local` and listens on port 3003.
- Run `npm run lint`, `npm run typecheck`, and `npm test`. Run `npm run test:e2e` against a running frontend. Set `PLAYWRIGHT_BASE_URL` when testing a port other than 3003.
- `npm run build` loads `.env.production.local` for local production builds. `npm start` runs the Nitro entry point at `.output/server/index.mjs`.

## Main Content Spacing

- Below 640px, use 16px on each side and 24px at the top and bottom.
- At 640px and above (`sm`), use 20px on each side and 40px at the top and bottom.
- Apply this padding once in the main content container. Use the larger of the standard bottom padding and `env(safe-area-inset-bottom)`.
- Editor workspaces use the full main container with zero padding.

## Environment Variables

- When adding, changing, renaming, or removing an environment variable, update `.env.example`, the local environment configuration, and the GitHub Actions `production` environment secrets in the same task.
- Use placeholders for secrets in `.env.example`. Keep actual secret values out of version control.

## Server Restarts

- 서버는 사용자가 명시적으로 요청한 경우에만 재시작한다.
