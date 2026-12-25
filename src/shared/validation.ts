import { defaultSettings, PRESET_IDS, type BackgroundFit, type SearchEngine, type Settings, type Shortcut, type ThemeMode } from '../types'

export function normalizeHttpUrl(raw: string): string {
  const value = raw.trim()
  if (!value || value.length > 2048) throw new Error('请输入不超过 2048 字符的网站地址')
  const candidate = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value) ? value : `https://${value}`
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    throw new Error('请输入有效的网站地址')
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
    throw new Error('仅支持有效的 HTTP 或 HTTPS 地址')
  }
  return url.toString()
}

export function normalizeTitle(raw: string): string {
  const title = raw.trim()
  if (!title) throw new Error('请输入网站名称')
  if ([...title].length > 80) throw new Error('网站名称不能超过 80 个字符')
  return title
}

export function titleFromUrl(raw: string): string {
  const hostname = new URL(normalizeHttpUrl(raw)).hostname.replace(/^www\./, '')
  return hostname || '未命名网站'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function parseShortcut(value: unknown): Shortcut | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id || value.id.length > 100) return null
  if (typeof value.title !== 'string' || typeof value.url !== 'string') return null
  if (typeof value.order !== 'number' || !Number.isInteger(value.order) || value.order < 0) return null
  if (!validTimestamp(value.createdAt) || !validTimestamp(value.updatedAt)) return null
  if (value.iconKey !== null && (typeof value.iconKey !== 'string' || !/^icon:[a-f\d-]{36}$/i.test(value.iconKey))) return null
  try {
    return {
      id: value.id,
      title: normalizeTitle(value.title),
      url: normalizeHttpUrl(value.url),
      iconKey: value.iconKey as string | null,
      order: value.order as number,
      createdAt: value.createdAt,
      updatedAt: value.updatedAt
    }
  } catch {
    return null
  }
}

export function parseShortcuts(value: unknown): Shortcut[] {
  if (!Array.isArray(value)) return []
  return value.map(parseShortcut).filter((item): item is Shortcut => item !== null).sort((a, b) => a.order - b.order)
}

export function parseSettings(value: unknown): Settings {
  if (!isRecord(value) || value.version !== 1) return defaultSettings()
  const settings = defaultSettings()
  const themes: ThemeMode[] = ['system', 'light', 'dark']
  if (themes.includes(value.theme as ThemeMode)) settings.theme = value.theme as ThemeMode
  const searchEngines: SearchEngine[] = ['google', 'bing', 'baidu']
  if (searchEngines.includes(value.searchEngine as SearchEngine)) settings.searchEngine = value.searchEngine as SearchEngine
  if (typeof value.searchHistoryEnabled === 'boolean') settings.searchHistoryEnabled = value.searchHistoryEnabled
  if (typeof value.searchSuggestionsEnabled === 'boolean') settings.searchSuggestionsEnabled = value.searchSuggestionsEnabled
  if (!isRecord(value.background)) return settings
  const source = value.background
  const fits: BackgroundFit[] = ['cover', 'contain', 'tile']
  if (fits.includes(source.fit as BackgroundFit)) settings.background.fit = source.fit as BackgroundFit
  if (source.overlay === null) settings.background.overlay = null
  if (typeof source.overlay === 'number' && Number.isFinite(source.overlay) && source.overlay >= 0 && source.overlay <= 70) {
    settings.background.overlay = source.overlay
  }
  if (typeof source.presetId === 'string' && PRESET_IDS.includes(source.presetId as typeof PRESET_IDS[number])) {
    settings.background.presetId = source.presetId
  }
  const validImageKey = typeof source.imageKey === 'string' && /^background:[a-f\d-]{36}$/i.test(source.imageKey)
  if (source.type === 'image' && validImageKey) {
    settings.background.type = 'image'
    settings.background.imageKey = source.imageKey as string
  }
  return settings
}
