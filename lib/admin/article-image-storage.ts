import sharp from 'sharp';
import { adminStorage } from '@/lib/firebase/admin';

/** 記事用画像の最大幅（アップロード API と同じ） */
export const ARTICLE_IMAGE_MAX_WIDTH = 2000;

/**
 * 画像を最大幅 2000px の WebP（品質 80%）にして Storage の articles/ に保存し、公開 URL を返す。
 * 管理画面の画像アップロードと、本文に埋め込まれた画像の置き換えの両方で使う。
 */
export async function saveArticleImageAsWebp(buffer: Buffer): Promise<string> {
  const image = sharp(buffer);
  const metadata = await image.metadata();
  const width = metadata.width || 0;

  const resizedImage =
    width > ARTICLE_IMAGE_MAX_WIDTH
      ? image.resize(ARTICLE_IMAGE_MAX_WIDTH, null, { withoutEnlargement: true })
      : image;

  const optimizedBuffer = await resizedImage.webp({ quality: 80 }).toBuffer();

  const bucket = adminStorage.bucket();
  const timestamp = Date.now();
  const randomString = Math.random().toString(36).substring(2, 15);
  const fileName = `articles/${timestamp}_${randomString}.webp`;
  const fileRef = bucket.file(fileName);

  await fileRef.save(optimizedBuffer, {
    metadata: {
      contentType: 'image/webp',
    },
  });
  await fileRef.makePublic();
  return `https://storage.googleapis.com/${bucket.name}/${fileName}`;
}
