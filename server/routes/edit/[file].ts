import { dirname, resolve } from 'node:path';
import serveStatic from 'serve-static';
import { fromNodeMiddleware } from 'h3';

// Nitro's default public-asset response cannot seek within a video byte range.
const publicDir = import.meta.dev
  ? resolve('public')
  : resolve(dirname(process.argv[1]!), '../public');
export default fromNodeMiddleware(
  serveStatic(resolve(publicDir, 'media'), { fallthrough: false })
);
