/** Known WP slug typos -> canonical slug (middleware + link rewrite). */
export const ARTICLE_SLUG_REDIRECTS: Record<string, string> = {
  'trip-sightseeingrip-sightseeing-accessible-tourism': 'trip-sightseeing-accessible-tourism',
  'trip-sightseeingrip-rental-welfare-vehicles': 'trip-rental-welfare-vehicles',
  'trip-sightseeingrip-sightseeing-osaka-expo': 'trip-osaka-expo-experience',
  'hotel-universal%e2%80%90tourism': 'hotel-universal-tourism',
  /** WP 移行対象外だった旧 slug → コミュニケーションツール記事へ */
  'communication-board': 'denwaonegai',
};
/**
 * WordPress固定ページのリダイレクトマッピング
 * key: WordPress側のパス（先頭・末尾スラッシュなし）
 * value: 新サイトの /ja/ 以下のパス（空文字の場合はホームへリダイレクト）
 *
 * 言語なしの旧URL（/verified-locations/）は middleware で転送する。
 * 言語付き（/ja/verified-locations/）は固定ページが無いときだけ、ページ側で転送する。
 */
export const WP_PAGE_REDIRECTS: Record<string, string> = {
  'recruitment-information/occupation': 'recruitment-occupation',
  'recruitment-information/seeking-person': 'recruitment-seeking-person',
  'recruitment-information/organizational-culture': 'recruitment-organizational-culture',
  'service-lp': 'service',
  'verified-locations': 'verified-locations-map',
  /** 飲食店・宿泊施設向けの資料請求ページ（写真の撮り方）→ 掲載概要の資料ダウンロード */
  'barrier-free-how-to-take-photos': 'barrier-free-media',
  'customer-service-guidebook': 'service',
  'challenger': 'media',
  'list': 'media',
  /** 「Ayumiからお知らせ」→ お知らせカテゴリー */
  'ayumi-info': 'categories/notification',
  'life-hacks': 'categories/life-hacks',
  'web-writer-introduction': 'media',
  'adviser': '',
  'barrierfree-fand-explanation': '',
};

/**
 * WordPress のカテゴリー slug → 新サイトのカテゴリー slug。
 * カテゴリーが見つからないときだけ、ページ側で転送する（転送先が無いサイトでは 404 のまま）。
 */
export const LEGACY_CATEGORY_SLUG_REDIRECTS: Record<string, string> = {
  system: 'system-law',
  hotel: 'accommodation',
};
