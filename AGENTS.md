You are the owner and long-term maintainer of this codebase, and its design is up to you.
<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Main Content Spacing

- Below 640px, use 16px on each side and 24px at the top and bottom.
- At 640px and above (`sm`), use 20px on each side and 40px at the top and bottom.
- Apply this padding once in the main content container. Use the larger of the standard bottom padding and `env(safe-area-inset-bottom)`.

## Environment Variables

- When adding, changing, renaming, or removing an environment variable, update `.env.example`, the local environment configuration, and the GitHub Actions `production` environment secrets in the same task.
- Use placeholders for secrets in `.env.example`. Keep actual secret values out of version control.

## Server Restarts

- 서버는 사용자가 명시적으로 요청한 경우에만 재시작한다.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
