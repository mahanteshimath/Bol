import { apiCall, backend } from './backend';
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

/** Square-crops around `box` (or the centre) and compresses to WebP ≤ 200 KB. Pass a bitmap to crop many boxes from one photo. */
export async function cropToCard(source: Blob | ImageBitmap, box?: Box): Promise<Blob> {
  const img = source instanceof Blob ? await createImageBitmap(source) : source;
  try {
    return await squareCrop(img, box);
  } finally {
    if (source instanceof Blob) img.close();
  }
}

async function squareCrop(img: ImageBitmap, box?: Box): Promise<Blob> {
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

const ext = (blob: Blob) =>
  blob.type === 'audio/mpeg' ? 'mp3' : blob.type.split(/[/;]/)[1] || 'bin';

/**
 * Scales a photo down to at most 2048 px (Rekognition takes JPEG or PNG, and phone photos are huge)
 * and re-encodes it as JPEG. Drawing it onto a canvas also applies the camera's rotation.
 */
export async function shrinkPhoto(source: Blob, maxSide = 2048): Promise<Blob> {
  const img = await createImageBitmap(source);
  try {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await encode(canvas, 0.82, 'image/jpeg');
  } finally {
    img.close();
  }
}

/** A short-lived S3 URL from the Bol API, which only signs keys under the caller's own media/<userId>/ folder. */
const sign = async (op: 'get' | 'put' | 'delete', key: string, contentType?: string) =>
  apiCall<{ url?: string; error?: string }>('/media/sign', { op, key, contentType });

async function transfer(url: string | undefined, init?: RequestInit) {
  const res = url ? await fetch(url, init) : undefined;
  if (!res?.ok) throw new Error(`media ${res?.status ?? 'refused'}`);
  return res;
}

/**
 * Uploads to the parent's private folder and keeps a copy on the device (not for scene photos,
 * which are large and thrown away once their cards are saved). Returns the S3 key.
 */
export async function uploadMedia(folder: 'images' | 'audio' | 'scenes', name: string, blob: Blob) {
  const userId = (await backend.auth.getSession()).data?.session?.user.id;
  if (!userId) throw new Error('Not signed in');
  const key = `media/${userId}/${folder}/${name}.${ext(blob)}`;
  const { url } = await sign('put', key, blob.type);
  await transfer(url, { method: 'PUT', body: blob, headers: { 'content-type': blob.type } });
  if (folder !== 'scenes') await db.blobs.put({ key, blob });
  return key;
}

/** Device copy first; downloads (and keeps) it only if missing. */
export async function getMedia(key: string): Promise<Blob> {
  const hit = await db.blobs.get(key);
  if (hit) return hit.blob;
  const blob = await (await transfer((await sign('get', key)).url)).blob();
  await db.blobs.put({ key, blob });
  return blob;
}

export const cachedMedia = async (key: string) => (await db.blobs.get(key))?.blob;

export async function removeMedia(key: string) {
  await db.blobs.delete(key);
  const { error } = await sign('delete', key);
  if (error) throw new Error(error);
}

export const isMediaKey = (key: string | null | undefined): key is string =>
  !!key?.startsWith('media/');
