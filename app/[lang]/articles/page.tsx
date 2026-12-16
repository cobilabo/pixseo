import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import Image from 'next/image';
import Link from 'next/link';
import {
  getArticlesServer,
  getArticlesCountServer,
  getMediaIdFromHost,
  getSiteInfo,
  getTheme,
  getPopularArticlesServer,
  getRecommendedArticlesServer,
  getRecentArticlesServer,
  getAllCategoriesServer as getCategoriesServer,
  getCategoriesWithCountServer,
  getAllTagsServer as getTagsServer,
  getPopularSearchTagsServer,
  getApprovedPopularKeywordsServer,
} from '@/lib/firebase/cached';
import { getCombinedStyles } from '@/lib/firebase/theme-helper';
import { getSiteOrigin } from '@/lib/site-url';
import { Lang, LANG_REGIONS, SUPPORTED_LANGS, isValidLang } from '@/types/lang';
import { localizeSiteInfo, localizeTheme, localizeCategory, localizeArticle } from '@/lib/i18n/localize';
import { t } from '@/lib/i18n/translations';
import { shouldReturn404ForMissingTenant } from '@/lib/firebase/media-tenant-helper';
import MediaHeader from '@/components/layout/MediaHeader';
import CategoryBar from '@/components/layout/CategoryBar';
import FirstView from '@/components/layout/FirstView';
import ArticleCard from '@/components/articles/ArticleCard';
import FooterContentRenderer from '@/components/blocks/FooterContentRenderer';
import FooterTextLinksRenderer from '@/components/blocks/FooterTextLinksRenderer';
import ScrollToTopButton from '@/components/common/ScrollToTopButton';
import SidebarSnsLinks from '@/components/common/SidebarSnsLinks';
import SidebarBanners from '@/components/common/SidebarBanners';
import SidebarRenderer from '@/components/common/SidebarRenderer';
import SearchWidget from '@/components/search/SearchWidget';
import { resolveFeaturedTags } from '@/lib/search/featured-tags';

interface PageProps {
  params: {
    lang: string;
  };
  searchParams: {
    page?: string;
  };
}

// ISR: 10分ごとに再生成（記事更新時は revalidatePath で即時反映）
export const revalidate = 600;

// 動的にメタデータを生成
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const lang = isValidLang(params.lang) ? params.lang as Lang : 'ja';
  const mediaId = await getMediaIdFromHost();
  const host = headers().get('host') || '';

  if (shouldReturn404ForMissingTenant(host, mediaId)) {
    notFound();
  }

  if (!mediaId) {
    return {
      title: '記事一覧',
      description: '',
    };
  }

  const rawSiteInfo = await getSiteInfo(mediaId);
  const siteInfo = localizeSiteInfo(rawSiteInfo, lang);
  const origin = getSiteOrigin();

  return {
    title: `記事一覧 | ${siteInfo.name}`,
    description: siteInfo.description || '記事一覧',
    robots: {
      index: rawSiteInfo.allowIndexing,
      follow: rawSiteInfo.allowIndexing,
    },
    icons: rawSiteInfo.faviconUrl ? {
      icon: rawSiteInfo.faviconUrl,
      apple: rawSiteInfo.faviconUrl,
    } : undefined,
    alternates: {
      canonical: `${origin}/${lang}/articles`,
      languages: {
        'ja-JP': `${origin}/ja/articles`,
        'en-US': `${origin}/en/articles`,
        'zh-CN': `${origin}/zh/articles`,
        'ko-KR': `${origin}/ko/articles`,
        'x-default': `${origin}/ja/articles`,
      },
    },
    openGraph: {
      title: `記事一覧 | ${siteInfo.name}`,
      description: siteInfo.description || '記事一覧',
      locale: LANG_REGIONS[lang],
      alternateLocale: SUPPORTED_LANGS.filter(l => l !== lang).map(l => LANG_REGIONS[l]),
    },
  };
}

export default async function ArticlesPage({ params, searchParams }: PageProps) {
  const lang = isValidLang(params.lang) ? params.lang as Lang : 'ja';
  
  // mediaIdとhostを取得
  const mediaId = await getMediaIdFromHost();
  const headersList = headers();
  const host = headersList.get('host') || '';

  if (shouldReturn404ForMissingTenant(host, mediaId)) {
    notFound();
  }

  // ページネーション設定
  const currentPage = parseInt(searchParams.page || '1', 10);
  const articlesPerPage = 30;
  const offset = (currentPage - 1) * articlesPerPage;
  
  // サイト設定、Theme、記事、総記事数、カテゴリー、タグ、人気タグを並列取得
  const [rawSiteInfo, rawTheme, articles, totalArticles, popularArticles, recommendedArticles, recentArticles, allCategories, allCategoriesWithCount, allTags, popularSearchTags, popularSearchKeywords] = await Promise.all([
    getSiteInfo(mediaId || ''),
    getTheme(mediaId || ''),
    getArticlesServer({ limit: articlesPerPage, offset, mediaId: mediaId || undefined }),
    getArticlesCountServer(mediaId || undefined),
    getPopularArticlesServer(10, mediaId || undefined),
    getRecommendedArticlesServer(10, mediaId || undefined),
    getRecentArticlesServer(10, mediaId || undefined),
    getCategoriesServer(),
    getCategoriesWithCountServer({ mediaId: mediaId || undefined }),
    getTagsServer(),
    mediaId ? getPopularSearchTagsServer(mediaId, 30, 20) : Promise.resolve([]),
    mediaId ? getApprovedPopularKeywordsServer(mediaId, 0, 50) : Promise.resolve([]),
  ]);
  
  // 多言語化
  const siteInfo = localizeSiteInfo(rawSiteInfo, lang);
  const theme = localizeTheme(rawTheme, lang);
  const hasArticlesFvHeading = Boolean(rawTheme.firstView && theme.firstView?.imageUrl);
  const categories = allCategories
    .filter(cat => !mediaId || cat.mediaId === mediaId)
    .map(cat => localizeCategory(cat, lang));
  const categoriesWithCount = allCategoriesWithCount
    .filter(cat => !mediaId || cat.mediaId === mediaId)
    .map(cat => ({ ...localizeCategory(cat, lang), articleCount: cat.articleCount }));
  const localizedArticles = articles.map(art => localizeArticle(art, lang));
  const localizedPopularArticles = popularArticles.map(art => localizeArticle(art, lang));
  const localizedRecentArticles = recentArticles.map(art => localizeArticle(art, lang));
  // おすすめ記事（おすすめカテゴリーに属する記事、なければ人気記事をフォールバック）
  const localizedRecommendedArticles = recommendedArticles.length > 0
    ? recommendedArticles.map(art => localizeArticle(art, lang))
    : localizedPopularArticles;
  
  // ページネーション計算
  const totalPages = Math.ceil(totalArticles / articlesPerPage);
  
  // タグのローカライズ（SearchWidget用）
  const sidebarTags = allTags
    .filter(tag => !mediaId || tag.mediaId === mediaId)
    .map(tag => ({
      id: tag.id,
      name: (tag as any)[`name_${lang}`] || tag.name,
      slug: tag.slug,
    }));

  const featuredTags = resolveFeaturedTags(
    sidebarTags,
    rawTheme.searchSettings?.featuredTagsSettings?.tagIds
  );
  
  // ThemeスタイルとカスタムCSSを生成
  const combinedStyles = getCombinedStyles(rawTheme);
  
  // フッターブロックを取得（themeから）
  const footerBlocks = rawTheme.footerBlocks?.filter((block: any) => block.imageUrl) || [];
  const footerContents = theme.footerContents?.filter((content: any) => content.imageUrl) || [];
  const footerTextLinkSections = theme.footerTextLinkSections?.filter((section: any) => section.title || section.links?.length > 0) || [];

  // JSON-LD構造化データ（CollectionPage）
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `記事一覧 - ${siteInfo.name}`,
    description: `${siteInfo.name}の記事一覧`,
    url: `https://${host}/${lang}/articles`,
    inLanguage: LANG_REGIONS[lang],
    isPartOf: {
      '@type': 'WebSite',
      name: siteInfo.name,
      url: `https://${host}/${lang}`,
    },
  };

  const themeClass = rawTheme.layoutTheme === 'furatto' ? 'theme-furatto-default' : '';

  return (
    <div className={`min-h-screen ${themeClass}`} style={{ backgroundColor: rawTheme.backgroundColor }}>
      {/* Themeスタイル注入 */}
      <style dangerouslySetInnerHTML={{ __html: combinedStyles }} />

      {/* JSON-LD構造化データ */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* FV（ファーストビュー）- 最上部に配置 */}
      {rawTheme.firstView && (
        <FirstView 
          settings={theme.firstView}
          customTitle={t('meta.articleList', lang)}
          customSubtitle="ARTICLES"
          showCustomContent={true}
        />
      )}

      {/* ヘッダー - FVの上に重ねる */}
      <MediaHeader 
        siteName={siteInfo.name} 
        siteInfo={rawSiteInfo}
        menuSettings={theme.menuSettings}
        menuBackgroundColor={rawTheme.menuBackgroundColor}
        menuTextColor={rawTheme.menuTextColor}
        lang={lang}
        layoutTheme={rawTheme.layoutTheme}
        snsSettings={rawTheme.snsSettings}
      />

      {/* カテゴリーバー / グローバルメニュー */}
      <CategoryBar 
        categories={categories} 
        variant="half" 
        lang={lang} 
        globalNavItems={theme.menuSettings?.globalNavItems}
        globalMenuDesign={rawTheme.menuSettings?.globalMenuDesign}
        layoutTheme={rawTheme.layoutTheme}
      />

      {/* メインコンテンツエリア以降（背景色付き・前面・カテゴリーパネルの下半分に重なる） */}
      <div className="relative -mt-24 pt-16 md:pt-32" style={{ backgroundColor: rawTheme.backgroundColor, zIndex: 10 }}>
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* メインカラム（70%） */}
          <div className="flex-1 lg:w-[70%]">
            {/* 記事一覧 */}
            <section>
              {!hasArticlesFvHeading && (
                <div className="text-center mb-8">
                  <h1 className="text-xl font-bold text-gray-900 mb-1">{t('meta.articleList', lang)}</h1>
                  <p className="text-xs text-gray-500 uppercase tracking-wider">ARTICLES</p>
                </div>
              )}
              <div className="text-center mb-8">
                <h2 className="text-xl font-bold text-gray-900 mb-1">{t('section.recentArticles', lang)}</h2>
                <p className="text-xs text-gray-500 uppercase tracking-wider">{t('section.recentArticlesEn', lang)}</p>
              </div>
              {localizedArticles.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {localizedArticles.map((article) => (
                      <ArticleCard key={article.id} article={article} lang={lang} />
                    ))}
                  </div>
                  
                  {/* ページネーション */}
                  {totalPages > 1 && (
                    <div className="mt-12 flex justify-center items-center gap-2">
                      {/* 前へボタン */}
                      {currentPage > 1 && (
                        <Link
                          href={`/${lang}/articles/?page=${currentPage - 1}`}
                          className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          ← {t('pagination.previous', lang)}
                        </Link>
                      )}
                      
                      {/* ページ番号 */}
                      <div className="flex gap-2">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                          // 最初の3ページ、現在のページ周辺、最後の3ページのみ表示
                          if (
                            pageNum <= 3 ||
                            pageNum >= totalPages - 2 ||
                            (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                          ) {
                            return (
                              <Link
                                key={pageNum}
                                href={`/${lang}/articles/?page=${pageNum}`}
                                className={`px-4 py-2 rounded-lg transition-colors ${
                                  pageNum === currentPage
                                    ? 'bg-blue-600 text-white font-semibold'
                                    : 'bg-white border border-gray-300 hover:bg-gray-50'
                                }`}
                              >
                                {pageNum}
                              </Link>
                            );
                          } else if (
                            pageNum === 4 ||
                            pageNum === totalPages - 3
                          ) {
                            return <span key={pageNum} className="px-2 py-2">...</span>;
                          }
                          return null;
                        })}
                      </div>
                      
                      {/* 次へボタン */}
                      {currentPage < totalPages && (
                        <Link
                          href={`/${lang}/articles/?page=${currentPage + 1}`}
                          className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          {t('pagination.next', lang)} →
                        </Link>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-12">
                  <p className="text-gray-600">{t('message.noArticles', lang)}</p>
                </div>
              )}
            </section>
          </div>

          {/* サイドバー（30%） */}
          <aside className="w-full lg:w-[30%] space-y-6">
            {/* 検索ウィジェット（ふらっとテーマ専用・サイドバー表示の場合） */}
            {rawTheme.layoutTheme === 'furatto' && rawTheme.searchSettings?.displayPages?.sidebar && (
              <SearchWidget
                searchSettings={rawTheme.searchSettings}
                mediaId={mediaId || undefined}
                lang={lang}
                tags={sidebarTags}
                categories={categories}
                featuredTags={featuredTags}
                popularTags={popularSearchTags}
                popularKeywords={popularSearchKeywords}
                variant="compact"
              />
            )}

            {/* サイドコンテンツ（設定に基づく） */}
            <SidebarRenderer
              sideContentItems={theme.sideContentItems ?? rawTheme.sideContentItems}
              sideContentHtmlItems={rawTheme.sideContentHtmlItems}
              recentArticles={localizedRecentArticles}
              popularArticles={localizedPopularArticles}
              recommendedArticles={localizedRecommendedArticles}
              categories={categoriesWithCount}
              lang={lang}
            />

            {/* バナーエリア */}
            {footerBlocks.length > 0 && (
              <SidebarBanners blocks={footerBlocks} />
            )}

            {/* Xタイムライン */}
            <SidebarSnsLinks snsSettings={rawTheme.snsSettings} lang={lang} />
          </aside>
        </div>
      </main>

      {/* フッターコンテンツ（画面横いっぱい） */}
      {footerContents.length > 0 && (
        <section className="w-full">
          <FooterContentRenderer contents={footerContents} lang={lang} />
        </section>
      )}

      {/* フッター */}
      <footer style={{ backgroundColor: rawTheme.footerBackgroundColor }} className="text-white">
        {footerTextLinkSections.length > 0 ? (
          <div className="py-12">
            <FooterTextLinksRenderer sections={footerTextLinkSections} siteInfo={siteInfo} lang={lang} layoutTheme={rawTheme.layoutTheme} />

            {/* コピーライト */}
            <div className="w-full border-t border-gray-700 pt-6">
              <p className="text-gray-400 text-sm text-center">
                © {new Date().getFullYear()} {siteInfo.name}. All rights reserved.
              </p>
            </div>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto px-0 py-12">
            <div className="text-center space-y-4">
              <p className="text-2xl font-bold">{siteInfo.name}</p>
              {siteInfo.description && (
                <p className="text-gray-300 max-w-2xl mx-auto">
                  {siteInfo.description}
                </p>
              )}
              <p className="text-gray-400 text-sm pt-4">
                © {new Date().getFullYear()} {siteInfo.name}. All rights reserved.
              </p>
            </div>
          </div>
        )}
      </footer>
      </div>

      {/* 上に戻るボタン */}
      <ScrollToTopButton primaryColor={rawTheme.primaryColor} />
    </div>
  );
}

