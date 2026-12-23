import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  hasWidthComparison,
  screeningFiles
} from '../server/utils/local-screening';

const files = [
  'index.html',
  'studio.html',
  'review/chapters.js',
  'review/studio.js',
  'review/viewer.js',
  'review/reel-03.jpg',
  'Hype-Busan-15s-FHD.mp4',
  'Hype-Busan-15s-FHD.ko.vtt',
  'studio/Hype-Area-Compare.mp4',
  'studio/Hype-Frames-Compare.mp4',
  'studio/Hype-Resolution-Compare.mp4'
];
let dir: string;
function manifest(list: string[]) {
  writeFileSync(
    join(dir, 'SHA256SUMS'),
    list.map((name) => 'a'.repeat(64) + '  ' + name + '\n').join('')
  );
}
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hype-screening-'));
  for (const file of [...files, 'private.txt']) {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'test');
  }
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it('keeps the standard gallery available without the optional three full-width examples', () => {
  const optional = [
    'studio/Hype-Gwangalli-Compare-6s.mp4',
    'studio/Hype-Gwangalli-FHD-3s.mp4',
    'studio/Hype-Gwangalli-Studio-4s.mp4'
  ];
  for (const path of optional) writeFileSync(join(dir, path), 'test');
  for (const missing of optional) {
    manifest([...files, ...optional.filter((path) => path !== missing)]);
    const result = screeningFiles(dir);
    expect(result).toBeDefined();
    expect(hasWidthComparison(result!)).toBe(false);
  }
  manifest([...files, ...optional]);
  expect(hasWidthComparison(screeningFiles(dir)!)).toBe(true);
});

it('offers the screening only when both the film and the model comparison are present', () => {
  expect(screeningFiles(dir)).toBeUndefined();
  manifest(files);
  expect(screeningFiles(dir)).toEqual(new Set(files));
  rmSync(join(dir, 'Hype-Busan-15s-FHD.mp4'));
  expect(screeningFiles(dir)).toBeUndefined();
});

it('ignores an incomplete or ambiguous screening manifest', () => {
  manifest(files.slice(0, -1));
  expect(screeningFiles(dir)).toBeUndefined();
  for (const extra of [
    'index.html',
    '../private.txt',
    'review/../private.txt',
    '.env',
    'my_project.db'
  ]) {
    manifest([...files, extra]);
    expect(screeningFiles(dir)).toBeUndefined();
  }
});

it.skipIf(process.platform === 'win32')(
  'rejects linked files inside the screening',
  () => {
    manifest(files);
    const poster = join(dir, 'review', 'reel-03.jpg');
    rmSync(poster);
    symlinkSync(join(dir, 'private.txt'), poster);
    expect(screeningFiles(dir)).toBeUndefined();
  }
);
