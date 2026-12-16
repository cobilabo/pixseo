/**
 * インライン style から取り除くプロパティか。
 * - font-size: 本文の文字サイズはテーマの CSS に任せる
 * - --tw-*: Tailwind を使ったページを表示中のブラウザからコピーすると、
 *   全要素に `--tw-translate-x: 0; --tw-rotate: 0; …` が 1 要素 1KB 前後付いてくる。
 *   見た目には効かないのに、本文が数十万バイトに膨らみ、記事が
 *   Firestore の上限（1MiB）を超えて保存できなくなる。
 */
function isStrippedInlineStyleProp(prop: string): boolean {
  return prop === 'font-size' || prop.startsWith('--tw-');
}

/**
 * Remove font-size and Tailwind custom properties (--tw-*) from inline style
 * attributes so article body uses theme CSS.
 */
export function stripFontSizeFromCssText(cssText: string): string {
  if (!cssText?.trim()) return '';

  return cssText
    .split(';')
    .map((rule) => rule.trim())
    .filter((rule) => {
      if (!rule) return false;
      const colon = rule.indexOf(':');
      if (colon === -1) return true;
      const prop = rule.slice(0, colon).trim().toLowerCase();
      return !isStrippedInlineStyleProp(prop);
    })
    .join('; ')
    .trim();
}

/** Strip font-size from inline style attributes in HTML (SSR-safe). */
export function stripInlineFontSizesFromHtml(html: string): string {
  if (!html?.trim()) return html ?? '';

  // 値に < > を含めない: 翻訳の分割などで閉じ引用符が欠けた壊れた style があると、
  // 次のタグの引用符まで読み進めて間の本文やタグごと消してしまうため。
  return html.replace(
    /\sstyle\s*=\s*(["'])([^<>]*?)\1/gi,
    (match, quote: string, style: string) => {
      const cleaned = stripFontSizeFromCssText(style);
      if (!cleaned) return '';
      return ` style=${quote}${cleaned}${quote}`;
    }
  );
}

/** Strip font-size from a parsed DOM tree (paste normalization on client). */
export function stripFontSizesFromElementTree(root: ParentNode): void {
  root.querySelectorAll('[style]').forEach((el) => {
    if (!(el instanceof HTMLElement)) return;

    const styleAttr = el.getAttribute('style');
    if (!styleAttr) return;

    const cleaned = stripFontSizeFromCssText(styleAttr);
    if (cleaned) el.setAttribute('style', cleaned);
    else el.removeAttribute('style');
  });
}