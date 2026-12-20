import { resolve } from 'node:path';
import { fromNodeMiddleware } from 'h3';
import serveStatic from 'serve-static';
import { hasWidthComparison, screeningFiles } from '../utils/local-screening';

const root = resolve('.hype-previews');
const files = screeningFiles(resolve(root, 'screening'));
const fullWidth = !!files && hasWidthComparison(files);
const prefix = '/screening/';
const serve = fromNodeMiddleware(
  serveStatic(root, {
    cacheControl: false,
    fallthrough: false,
    index: false,
    redirect: false
  })
);

export default defineEventHandler((event) => {
  const available = files && getHeader(event, 'x-hype-offline') === '1';
  if (available) event.context.localScreening = { fullWidth };
  const path = event.path.split('?')[0]!;
  if (!path.startsWith(prefix)) return;
  if (!available || !files.has(path.slice(prefix.length)))
    throw createError({ statusCode: 404 });
  if (event.method !== 'GET' && event.method !== 'HEAD') {
    setResponseHeader(event, 'Allow', 'GET, HEAD');
    throw createError({ statusCode: 405 });
  }
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  });
  return serve(event);
});
