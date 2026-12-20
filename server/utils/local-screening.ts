import { readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

export function hasWidthComparison(files: ReadonlySet<string>) {
  return [
    'studio/Hype-Gwangalli-Compare-6s.mp4',
    'studio/Hype-Gwangalli-FHD-3s.mp4',
    'studio/Hype-Gwangalli-Studio-4s.mp4'
  ].every((file) => files.has(file));
}

// The offline launcher supplies a dedicated, read-only screening directory.
// Only serve files listed by its builder. No project or model paths live here.
export function screeningFiles(directory: string) {
  const files = new Set<string>();
  try {
    const root = realpathSync(directory);
    const lines = readFileSync(resolve(root, 'SHA256SUMS'), 'utf8').trimEnd();
    for (const line of lines.split(/\r?\n/)) {
      const file =
        /^[0-9a-f]{64}  ((?:(?:review|studio)\/)?[A-Za-z0-9_-]+(?:\.ko)?\.(?:html|css|js|jpg|svg|mp4|vtt|txt))$/.exec(
          line
        )?.[1];
      if (!file || files.has(file)) return;
      const path = resolve(root, file);
      if (realpathSync(path) !== path || !statSync(path).isFile()) return;
      files.add(file);
    }
    const required = [
      'index.html',
      'studio.html',
      'review/chapters.js',
      'review/studio.js',
      'review/viewer.js',
      'review/reel-03.jpg',
      'Hype-Busan-15s-FHD.mp4',
      'studio/Hype-Area-Compare.mp4',
      'studio/Hype-Frames-Compare.mp4',
      'studio/Hype-Resolution-Compare.mp4'
    ];
    if (required.every((file) => files.has(file))) return files;
  } catch {
    // The gallery is optional. Standalone and hosted builds work without it.
    return;
  }
}
