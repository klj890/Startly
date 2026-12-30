import type { AssetRecord } from '../types'
import { processIconBlob } from './images'

const MAX_DATA_URL_LENGTH = 512 * 1024

export function faviconUrl(pageUrl: string): string {
  const url = new URL(chrome.runtime.getURL('/_favicon/'))
  url.searchParams.set('pageUrl', pageUrl)
  url.searchParams.set('size', '256')
  return url.toString()
}

export async function captureFavicon(
  shortcutId: string,
  pageUrl: string,
  fallbackDataUrl?: string | null
): Promise<AssetRecord> {
  let primaryError: unknown
  try {
    const response = await fetch(faviconUrl(pageUrl), { signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error(`图标请求失败：${response.status}`)
    const sourceBlob = await response.blob()
    if (sourceBlob.size === 0) throw new Error('图标响应为空')
    return await processIconBlob(sourceBlob, shortcutId)
  } catch (error) {
    primaryError = error
  }

  if (
    typeof fallbackDataUrl === 'string' &&
    fallbackDataUrl.startsWith('data:image/') &&
    fallbackDataUrl.length <= MAX_DATA_URL_LENGTH
  ) {
    try {
      const response = await fetch(fallbackDataUrl)
      if (!response.ok) throw primaryError
      const sourceBlob = await response.blob()
      if (sourceBlob.size === 0) throw primaryError
      return await processIconBlob(sourceBlob, shortcutId)
    } catch {
      throw primaryError
    }
  }

  throw primaryError
}
