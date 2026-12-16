import { FieldValue } from 'firebase-admin/firestore';
import type { DocumentReference } from 'firebase-admin/firestore';
import { isFirestoreTooLargeError } from '@/lib/admin/inline-data-images';

function fieldBytes(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'string') return Buffer.byteLength(value, 'utf8');
  try {
    return Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
  } catch {
    return 0;
  }
}

/**
 * 保存しようとした記事の大きい項目を、名前とバイト数だけで並べる（本文は出さない）。
 * 1MiB 超えのとき、どの項目が大きいかをログから追えるようにする。
 */
export function summarizeLargestFields(
  doc: Record<string, unknown>,
  limit = 10
): string {
  return Object.entries(doc)
    .map(([key, value]) => {
      const bytes = fieldBytes(value) + Buffer.byteLength(key, 'utf8');
      const dataUris =
        typeof value === 'string' ? (value.match(/data:[a-z]+\//gi) || []).length : 0;
      return { key, bytes, dataUris };
    })
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, limit)
    .map(({ key, bytes, dataUris }) =>
      `${key}=${bytes}${dataUris > 0 ? `(data:${dataUris})` : ''}`
    )
    .join(', ');
}

/**
 * 記事を update する。1MiB を超えて断られたときは、どの項目が大きいかをログに出し、
 * content と同じ中身の content_ja を消して 1 回だけやり直す。
 * 公開ページは content_ja が無ければ content を使う（localizeArticle）。
 * やり直しても大きすぎるときは、そのエラーをそのまま投げる。
 */
export async function updateArticleWithSizeFallback(
  ref: DocumentReference,
  update: Record<string, unknown>,
  existing: Record<string, unknown> | null | undefined,
  label: string
): Promise<{ droppedContentJa: boolean }> {
  try {
    await ref.update(update);
    return { droppedContentJa: false };
  } catch (error) {
    if (!isFirestoreTooLargeError(error)) throw error;

    const merged: Record<string, unknown> = { ...(existing || {}), ...update };
    console.warn(
      `[記事サイズ] ${label}: 1MiB を超えたため保存できず。大きい項目: ${summarizeLargestFields(merged)}`
    );

    const content = typeof merged.content === 'string' ? merged.content : '';
    const contentJa = merged.content_ja;
    const canDropContentJa =
      content.trim() !== '' &&
      typeof contentJa === 'string' &&
      contentJa === content;
    if (!canDropContentJa) throw error;

    await ref.update({ ...update, content_ja: FieldValue.delete() });
    console.warn(
      `[記事サイズ] ${label}: content と同じ content_ja を消して保存し直した`
    );
    return { droppedContentJa: true };
  }
}
