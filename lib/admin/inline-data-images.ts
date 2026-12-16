import { createHash } from 'crypto';

/**
 * 本文 HTML に埋め込まれた画像（<img src="data:image/...;base64,...">）を
 * Storage の URL に置き換える。
 *
 * スクショなどを本文に直接貼り付けると、ブラウザが画像データを base64 のまま
 * 本文に入れてしまう。Firestore は 1 ドキュメント 1MiB までのため、
 * 数枚で記事が保存できなくなる。
 */

const DATA_IMAGE_SRC_RE =
  /(\bsrc\s*=\s*)(["'])\s*data:(image\/[a-z0-9.+-]+);base64,([^"']+)\2/gi;

/** 本文系フィールド（日本語版と翻訳版） */
export const ARTICLE_CONTENT_FIELDS = [
  'content',
  'content_ja',
  'content_en',
  'content_zh',
  'content_ko',
] as const;

export type UploadImage = (buffer: Buffer, mimeType: string) => Promise<string>;

export function hasInlineDataImage(html: unknown): html is string {
  if (typeof html !== 'string') return false;
  DATA_IMAGE_SRC_RE.lastIndex = 0;
  const found = DATA_IMAGE_SRC_RE.test(html);
  DATA_IMAGE_SRC_RE.lastIndex = 0;
  return found;
}

/**
 * html 中の base64 画像を upload して URL に差し替える。
 * 同じ画像は cache で 1 回だけアップロードする（content と content_ja の重複など）。
 * 1 枚の変換に失敗しても他の画像は差し替え、失敗した画像はそのまま残す。
 */
export async function replaceInlineDataImages(
  html: string,
  upload: UploadImage,
  cache: Map<string, Promise<string | null>> = new Map()
): Promise<{ html: string; replaced: number; failed: number }> {
  const matches = Array.from(html.matchAll(DATA_IMAGE_SRC_RE));
  if (matches.length === 0) return { html, replaced: 0, failed: 0 };

  const urls = await Promise.all(
    matches.map((m) => {
      const mimeType = m[3].toLowerCase();
      const base64 = m[4].replace(/\s+/g, '');
      const key = createHash('sha256').update(base64).digest('hex');
      let pending = cache.get(key);
      if (!pending) {
        pending = upload(Buffer.from(base64, 'base64'), mimeType).catch((error) => {
          console.error('[inline-data-images] 埋め込み画像のアップロードに失敗:', error);
          return null;
        });
        cache.set(key, pending);
      }
      return pending;
    })
  );

  let replaced = 0;
  let failed = 0;
  let index = 0;
  const out = html.replace(DATA_IMAGE_SRC_RE, (whole, prefix: string, quote: string) => {
    const url = urls[index++];
    if (!url) {
      failed++;
      return whole;
    }
    replaced++;
    return `${prefix}${quote}${url}${quote}`;
  });

  return { html: out, replaced, failed };
}

/**
 * 保存データの本文系フィールドにある埋め込み画像を URL に置き換える。
 * update に無いフィールドでも、既存ドキュメント側に埋め込み画像が残っていれば
 * 置き換えて update に入れる（Firestore の update は既存フィールドも含めた
 * 全体で 1MiB を判定するため）。
 */
export async function moveInlineImagesToStorage(
  update: Record<string, unknown>,
  existing: Record<string, unknown> | null | undefined,
  upload: UploadImage
): Promise<{ replaced: number; failed: number }> {
  const cache = new Map<string, Promise<string | null>>();
  let replaced = 0;
  let failed = 0;

  for (const field of ARTICLE_CONTENT_FIELDS) {
    const source = field in update ? update[field] : existing?.[field];
    if (!hasInlineDataImage(source)) continue;
    const result = await replaceInlineDataImages(source, upload, cache);
    update[field] = result.html;
    replaced += result.replaced;
    failed += result.failed;
  }

  return { replaced, failed };
}

/** Firestore の「ドキュメント／フィールドが大きすぎる」エラーか */
export function isFirestoreTooLargeError(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown; details?: unknown } | null;
  if (!e || e.code !== 3) return false;
  const text = `${typeof e.details === 'string' ? e.details : ''} ${
    typeof e.message === 'string' ? e.message : ''
  }`;
  return /exceeds the maximum allowed size|is longer than \d+ bytes/i.test(text);
}

export const ARTICLE_TOO_LARGE_MESSAGE =
  '記事のデータが大きすぎて保存できません（上限は1記事あたり1MBです）。本文に大きな表や埋め込みデータが入っていないか確認してください。';
