import { realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import catalog from '../../../tools/device-models.json';

type Asset = keyof typeof catalog.files;
const paths = Object.keys(catalog.files) as Asset[];
const engine = Object.keys(catalog.runtime.members);
const types: Record<string, string> = {
  wasm: 'application/wasm',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8'
};

// The installation root may be shared between local releases. Individual
// files must be regular, correctly sized files within that exact directory.
async function installed(root: string, asset: Asset) {
  const file = resolve(root, asset);
  try {
    if ((await realpath(file)) !== file) return false;
    const result = await stat(file);
    return result.isFile() && result.size === catalog.files[asset][0];
  } catch {
    return false;
  }
}

export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') {
    setResponseHeader(event, 'Allow', 'GET, HEAD');
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' });
  }
  const key = getRouterParam(event, 'asset') ?? '';
  const root = await realpath('.hype-models').catch(() => '');
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff'
  });
  if (key === 'available') {
    const sizes: Record<string, number> = {};
    if (root) {
      const found = new Set<string>();
      await Promise.all(
        paths.map(async (path) => {
          if (await installed(root, path)) found.add(path);
        })
      );
      if (engine.every((file) => found.has(file))) {
        for (const [id, files] of Object.entries(catalog.variants)) {
          if (files.every((file) => found.has(file))) {
            sizes[id] = files.reduce(
              (sum, path) => sum + Number(catalog.files[path as Asset][0]),
              0
            );
          }
        }
      }
    }
    return { version: catalog.version, sizes };
  }
  const asset = key as Asset;
  if (
    !root ||
    !Object.hasOwn(catalog.files, key) ||
    !(await installed(root, asset))
  ) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Model asset unavailable'
    });
  }
  setResponseHeaders(event, {
    'Content-Type': types[key.split('.').pop()!] ?? 'application/octet-stream',
    'Content-Length': String(catalog.files[asset][0])
  });
  if (event.method === 'HEAD') {
    event.node.res.end();
    return;
  }
  // Never read a full graph into Nitro's heap, even for simultaneous clients.
  return sendStream(
    event,
    createReadStream(resolve(root, asset), {
      highWaterMark: 256 * 1024
    })
  );
});
