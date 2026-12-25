export type ThemeMode = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'
export type BackgroundFit = 'cover' | 'contain' | 'tile'
export type SearchEngine = 'google' | 'bing' | 'baidu'
export type AssetMime = 'image/png' | 'image/jpeg' | 'image/webp'

export interface Shortcut {
  id: string
  title: string
  url: string
  iconKey: string | null
  order: number
  createdAt: number
  updatedAt: number
}

export interface BackgroundSettings {
  type: 'preset' | 'image'
  presetId: string
  imageKey: string | null
  fit: BackgroundFit
  overlay: number | null
}

export interface Settings {
  version: 1
  theme: ThemeMode
  background: BackgroundSettings
  searchEngine: SearchEngine
  searchHistoryEnabled: boolean
  searchSuggestionsEnabled: boolean
}

export interface SearchHistoryEntry {
  id: string
  query: string
  lastUsedAt: number
}

export interface AssetRecord {
  key: string
  blob: Blob
  mime: AssetMime
  width: number
  height: number
  createdAt: number
}

export const MAX_SHORTCUTS = 100
export const PRESET_IDS = ['morning-forest', 'sunset', 'coast', 'oat', 'dusk', 'ink'] as const
export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'system',
  searchEngine: 'google',
  searchHistoryEnabled: true,
  searchSuggestionsEnabled: false,
  background: {
    type: 'preset',
    presetId: 'morning-forest',
    imageKey: null,
    fit: 'cover',
    overlay: null
  }
}

export function defaultSettings(): Settings {
  return structuredClone(DEFAULT_SETTINGS)
}
