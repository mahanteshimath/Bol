import { downloadData, remove, uploadData } from 'aws-amplify/storage';
import { db } from './db';

/** A box in 0–1 image coordinates (Rekognition's BoundingBox shape). */
export type Box = { left: number; top: number; width: number; height: number };

const MAX_BYTES = 200 * 1024;

function encode(canvas: HTMLCanvasElement, quality: number, type = 'image/webp'): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('encode failed'));
        // Safari can't encode WebP and silently returns PNG: use JPEG there.
        if (type === 'image/webp' && blob.type !== type)
          return resolve(encode(canvas, quality, 'image/jpeg'));
        resolve(blob);
      },
      type,
      quality,
    ),
  );
}

/** Square-crops around `box` (or the centre) and compresses to WebP ≤ 200 KB. */
export async function cropToCard(source: Blob, box?: Box): Promise<Blob> {
  const img = await createImageBitmap(source);
  const { width: W, height: H } = img;
  const b = box
    ? { x: box.left * W, y: box.top * H, w: box.width * W, h: box.height * H }
    : { x: 0, y: 0, w: W, h: H };
  const side = Math.min(box ? Math.max(b.w, b.h) : Math.min(W, H), W, H);
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  const sx = clamp(b.x + b.w / 2 - side / 2, W - side);
  const sy = clamp(b.y + b.h / 2 - side / 2, H - side);

  for (const size of [512, 384, 256]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const blob = await encode(canvas, q);
      if (blob.size <= MAX_BYTES) return blob;
    }
  }
  throw new Error("That photo couldn't be made small enough. Please try another one.");
}

const ext = (blob: Blob) => blob.type.split(/[/;]/)[1] || 'bin';

/** Uploads to the parent's private folder and keeps a copy on the device. Returns the S3 path. */
export async function uploadMedia(folder: 'images' | 'audio', name: string, blob: Blob) {
  const { path } = await uploadData({
    path: ({ identityId }) => `media/${identityId}/${folder}/${name}.${ext(blob)}`,
    data: blob,
    options: { contentType: blob.type },
  }).result;
  await db.blobs.put({ key: path, blob });
  return path;
}

/** Device copy first; downloads (and keeps) it only if missing. */
export async function getMedia(key: string): Promise<Blob> {
  const hit = await db.blobs.get(key);
  if (hit) return hit.blob;
  const { body } = await downloadData({ path: key }).result;
  const blob = await body.blob();
  await db.blobs.put({ key, blob });
  return blob;
}

export const cachedMedia = async (key: string) => (await db.blobs.get(key))?.blob;

export async function removeMedia(key: string) {
  await db.blobs.delete(key);
  await remove({ path: key });
}

export const isMediaKey = (key: string | null | undefined): key is string =>
  !!key?.startsWith('media/');
