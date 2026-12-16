/** 記事保存 API の失敗のうち、理由を書いた人にそのまま見せるもの */
export class ArticleSaveError extends Error {}

const PAYLOAD_TOO_LARGE_MESSAGE =
  '送信する記事のデータが大きすぎて保存できません。本文に直接貼り付けた画像が多い場合は、画像ボタンからアップロードし直してください。';

/**
 * 保存 API のレスポンスから、画面に出す理由を取り出す。
 * サイズ超過（413）のときだけ理由を返し、それ以外は null。
 */
export async function readArticleSaveError(response: Response): Promise<ArticleSaveError | null> {
  if (response.status !== 413) return null;
  try {
    const data = await response.json();
    if (data && typeof data.message === 'string' && data.message) {
      return new ArticleSaveError(data.message);
    }
  } catch {
    // Vercel のリクエスト上限（4.5MB）超過では JSON が返らない
  }
  return new ArticleSaveError(PAYLOAD_TOO_LARGE_MESSAGE);
}
