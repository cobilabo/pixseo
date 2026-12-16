/**
 * サイト内リンクの末尾にスラッシュを付ける。
 *
 * next.config の trailingSlash: true により `/ja/contact` は `/ja/contact/` へ
 * 308 で転送される。リンクのたびに転送を挟むと Search Console の
 * 「ページにリダイレクトがあります」が増え、クロールも無駄になるため、
 * 最初から転送先の形でリンクする。
 *
 * - `/` で始まらないもの（外部 URL・mailto:・tel: など）と `//host` はそのまま
 * - クエリ・ハッシュは残し、その手前にスラッシュを入れる（`/ja/articles/?page=2`）
 * - 最後のセグメントに拡張子があるもの（`/file.pdf`）はそのまま
 */
export function withTrailingSlashHref(href: string): string {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return href;

  const cut = href.search(/[?#]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const rest = cut === -1 ? '' : href.slice(cut);

  if (path.endsWith('/')) return href;
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  if (lastSegment.includes('.')) return href;

  return `${path}/${rest}`;
}
