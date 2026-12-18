export const PHOTO_WIDTH = 288;
export const PHOTO_HEIGHT = 512;
const samples = PHOTO_WIDTH * PHOTO_HEIGHT;

// Normalize the relative inverse depth per shot. Discard isolated outliers,
// then box-filter to one byte per vertex on the 144 × 256 camera surface.
export function compactDepth(raw: Float32Array) {
  if (raw.length !== samples) throw Error('Unexpected depth grid');
  const sorted = new Float32Array(samples / 16);
  for (let i = 0; i < sorted.length; i++) sorted[i] = raw[i * 16];
  sorted.sort();
  const low = sorted[Math.floor(sorted.length * 0.015)];
  const high = sorted[Math.floor(sorted.length * 0.985)];
  const scale = 255 / Math.max(0.01, high - low);
  const map = new Uint8Array(samples / 4);
  let vertex = 0;
  for (let y = 0; y < PHOTO_HEIGHT; y += 2) {
    for (let x = 0; x < PHOTO_WIDTH; x += 2) {
      const i = y * PHOTO_WIDTH + x;
      const avg =
        (raw[i] +
          raw[i + 1] +
          raw[i + PHOTO_WIDTH] +
          raw[i + PHOTO_WIDTH + 1]) *
        0.25;
      if (!Number.isFinite(avg)) throw Error('Invalid depth value');
      map[vertex++] =
        high - low < 0.001
          ? 128
          : Math.min(255, Math.max(0, Math.round((avg - low) * scale)));
    }
  }
  return map;
}
export async function depthInput(source: string, signal: AbortSignal) {
  const res = await fetch(source, {
    signal,
    credentials: 'same-origin',
    mode: 'same-origin',
    redirect: 'error',
    cache: 'no-store'
  });
  if (!res.ok)
    throw Error('이 컷의 사진을 불러올 수 없어요. 대본을 확인해 주세요.');
  const image = await createImageBitmap(await res.blob());
  try {
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_WIDTH;
    canvas.height = PHOTO_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('사진을 읽을 수 없어요.');
    // Match the centered crop in StudioFiles.portraitJpeg.
    const w = Math.min(image.width, Math.floor((image.height * 9) / 16)),
      h = Math.min(image.height, Math.floor((image.width * 16) / 9));
    ctx.drawImage(
      image,
      Math.floor((image.width - w) / 2),
      Math.floor((image.height - h) / 2),
      w,
      h,
      0,
      0,
      PHOTO_WIDTH,
      PHOTO_HEIGHT
    );
    const { data } = ctx.getImageData(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
    const rgb = new Uint8ClampedArray(samples * 3);
    for (let i = 0; i < samples; i++) {
      rgb[i * 3] = data[i * 4];
      rgb[i * 3 + 1] = data[i * 4 + 1];
      rgb[i * 3 + 2] = data[i * 4 + 2];
    }
    return rgb;
  } finally {
    image.close();
  }
}

export function encodeDepth(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 4096)
    binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(binary);
}
