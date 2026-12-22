import jpeg from 'jpeg-js';
import type { Box } from './logic';

export type Raster = { data: Uint8Array; width: number; height: number };

export const decodeJpeg = (bytes: Uint8Array): Raster =>
  jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 400 });

const PAD = 0.08; // A little context around the object helps the model name it.

/** Crops `box` (plus padding) out of the photo, shrinks it to at most `maxSide` px and returns a JPEG. */
export function cropJpeg(img: Raster, box: Box, maxSide = 256): Uint8Array {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  const x0 = clamp(Math.floor((box.left - box.width * PAD) * img.width), 0, img.width - 1);
  const y0 = clamp(Math.floor((box.top - box.height * PAD) * img.height), 0, img.height - 1);
  const x1 = clamp(Math.ceil((box.left + box.width * (1 + PAD)) * img.width), x0 + 1, img.width);
  const y1 = clamp(Math.ceil((box.top + box.height * (1 + PAD)) * img.height), y0 + 1, img.height);
  const sw = x1 - x0;
  const sh = y1 - y0;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const from = ((y0 + Math.floor(y / scale)) * img.width + x0 + Math.floor(x / scale)) * 4;
      out.set(img.data.subarray(from, from + 4), (y * w + x) * 4);
    }
  return jpeg.encode({ data: out, width: w, height: h }, 80).data;
}
