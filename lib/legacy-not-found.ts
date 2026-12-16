import { notFound, permanentRedirect } from 'next/navigation';
import type { Lang } from '@/types/lang';
import { adminDb } from '@/lib/firebase/admin';
import { getCategoryServer } from '@/lib/firebase/cached';
import { LEGACY_CATEGORY_SLUG_REDIRECTS, WP_PAGE_REDIRECTS } from '@/lib/wp-slug-redirects';

/**
 * 旧 WordPress の URL で来たページが見つからないとき、今のページへ転送する。
 * 転送先が無ければ 404。どれも「そのサイトにページが無いとき」だけ呼ぶので、
 * 同じ slug のページを持つ別サイトには影響しない。
 */

function decodeSlug(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

/** 固定ページ: /ja/verified-locations/ → /ja/verified-locations-map/ など */
export function legacyPageOrNotFound(lang: Lang, slug: string): never {
  const target = WP_PAGE_REDIRECTS[decodeSlug(slug)];
  // 空文字（トップへ）は言語付き URL では使わない。トップへのまとめ転送は 404 扱いされやすい
  if (target) {
    permanentRedirect(`/${lang}/${target}/`);
  }
  notFound();
}

/** カテゴリー: /ja/categories/system/ → /ja/categories/system-law/ など */
export async function legacyCategoryOrNotFound(
  lang: Lang,
  slug: string,
  mediaId: string | null | undefined
): Promise<never> {
  const target = LEGACY_CATEGORY_SLUG_REDIRECTS[decodeSlug(slug)];
  if (target && mediaId && (await getCategoryServer(target, mediaId))) {
    permanentRedirect(`/${lang}/categories/${target}/`);
  }
  notFound();
}

/**
 * タグ: 旧 WordPress の日本語タグ（/tag/美容室/ → /ja/tags/美容室/）を、
 * 同じ名前の今のタグ（英字 slug）へ転送する。
 */
export async function legacyTagOrNotFound(
  lang: Lang,
  slug: string,
  mediaId: string | null | undefined
): Promise<never> {
  const name = decodeSlug(slug).trim();
  // 英数字だけの slug は今の形式なので、名前で探さない
  if (mediaId && name && !/^[\w-]+$/.test(name)) {
    const targetSlug = await findTagSlugByName(mediaId, name);
    if (targetSlug && targetSlug !== slug) {
      permanentRedirect(`/${lang}/tags/${targetSlug}/`);
    }
  }
  notFound();
}

/** 名前（日本語名）が一致するタグの slug。等価条件だけなので複合インデックスは不要 */
async function findTagSlugByName(mediaId: string, name: string): Promise<string | null> {
  try {
    for (const field of ['name', 'name_ja']) {
      const snapshot = await adminDb
        .collection('tags')
        .where('mediaId', '==', mediaId)
        .where(field, '==', name)
        .limit(1)
        .get();
      const slug = snapshot.docs[0]?.data().slug;
      if (typeof slug === 'string' && slug) return slug;
    }
  } catch (error) {
    console.error('[legacy-not-found] タグの検索に失敗:', error);
  }
  return null;
}
