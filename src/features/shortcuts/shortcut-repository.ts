import type { AssetRecord, Shortcut } from '../../types'
import { captureFavicon } from '../../shared/favicon'
import { normalizeHttpUrl, normalizeTitle, titleFromUrl } from '../../shared/validation'
import { deleteAsset, putAsset } from '../../storage/assets'
import { loadShortcuts, saveShortcuts } from '../../storage/local'
import { createShortcut, removeShortcut } from './shortcut-model'

const LOCK_NAME = 'startly:shortcuts'
let fallbackTail: Promise<void> = Promise.resolve()

/**
 * Serializes shortcut reads/writes across extension contexts (New Tab, Popup).
 * Callers must NOT nest `withShortcutsLock` calls because Web Locks are non-reentrant.
 */
export async function withShortcutsLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    let result!: T
    await navigator.locks.request<void>(LOCK_NAME, async () => {
      result = await operation()
    })
    return result
  }
  const previous = fallbackTail
  let release = (): void => {}
  fallbackTail = new Promise<void>(resolve => { release = resolve })
  await previous
  try {
    return await operation()
  } finally {
    release()
  }
}

export function findShortcutByUrl(shortcuts: Shortcut[], rawUrl: string): Shortcut | null {
  const targetUrl = normalizeHttpUrl(rawUrl)
  for (const item of shortcuts) {
    try {
      if (normalizeHttpUrl(item.url) === targetUrl) return item
    } catch {
      // Ignore malformed stored URLs
    }
  }
  return null
}

export function sanitizeTabTitle(rawTitle: string | undefined, normalizedUrl: string): string {
  const trimmed = rawTitle?.trim() ?? ''
  const base = trimmed || titleFromUrl(normalizedUrl)
  return Array.from(base).slice(0, 80).join('')
}

export interface SaveFavoriteOptions {
  url: string
  title?: string
  fallbackFavIconUrl?: string | null
  refreshIcon?: boolean | 'if-missing'
  updateTitleIfExists?: boolean
}

export interface SaveFavoriteResult {
  status: 'added' | 'updated' | 'exists'
  shortcut: Shortcut
  iconCaptured: boolean
  shortcuts: Shortcut[]
}

export async function saveOrUpdateFavorite(options: SaveFavoriteOptions): Promise<SaveFavoriteResult> {
  const url = normalizeHttpUrl(options.url)
  const title = normalizeTitle(sanitizeTabTitle(options.title, url))
  const refreshMode = options.refreshIcon ?? 'if-missing'

  let capturedRecord: AssetRecord | null = null
  if (refreshMode !== false) {
    try {
      capturedRecord = await captureFavicon('pending', url, options.fallbackFavIconUrl)
    } catch {
      capturedRecord = null
    }
  }

  return withShortcutsLock(async () => {
    const current = await loadShortcuts()
    const existing = findShortcutByUrl(current, url)

    if (!existing) {
      let next = createShortcut({ title, url }, current)
      const created = next[next.length - 1]
      if (!created) throw new Error('快捷方式未创建')

      let iconWritten = false
      if (capturedRecord) {
        const record: AssetRecord = { ...capturedRecord, key: `icon:${created.id}` }
        try {
          await putAsset(record)
          iconWritten = true
          next = next.map(item =>
            item.id === created.id ? { ...item, iconKey: record.key, updatedAt: Date.now() } : item
          )
        } catch (error) {
          console.warn('收藏图标保存失败，将在新标签页自动补取', error)
        }
      }

      await saveShortcuts(next)
      const savedShortcut = next.find(item => item.id === created.id) ?? created
      return {
        status: 'added',
        shortcut: savedShortcut,
        iconCaptured: iconWritten,
        shortcuts: next
      }
    }

    const titleChanged = Boolean(options.updateTitleIfExists) && existing.title !== title
    const allowIconWrite = refreshMode === true || (refreshMode === 'if-missing' && !existing.iconKey)
    let iconWritten = false
    let nextIconKey = existing.iconKey

    if (allowIconWrite && capturedRecord) {
      const record: AssetRecord = { ...capturedRecord, key: `icon:${existing.id}` }
      try {
        await putAsset(record)
        iconWritten = true
        nextIconKey = record.key
      } catch (error) {
        console.warn('更新收藏图标失败', error)
      }
    }

    if (titleChanged || iconWritten) {
      const updatedAt = Date.now()
      const next = current.map(item =>
        item.id === existing.id
          ? {
              ...item,
              title: options.updateTitleIfExists ? title : item.title,
              iconKey: iconWritten ? nextIconKey : item.iconKey,
              updatedAt
            }
          : item
      )
      await saveShortcuts(next)
      const updatedShortcut = next.find(item => item.id === existing.id) ?? existing
      return {
        status: 'updated',
        shortcut: updatedShortcut,
        iconCaptured: iconWritten,
        shortcuts: next
      }
    }

    return {
      status: 'exists',
      shortcut: existing,
      iconCaptured: false,
      shortcuts: current
    }
  })
}

export async function refreshFavoriteIcon(
  id: string,
  fallbackFavIconUrl?: string | null
): Promise<{ shortcut: Shortcut; shortcuts: Shortcut[] }> {
  const initial = await loadShortcuts()
  const target = initial.find(item => item.id === id)
  if (!target) throw new Error('快捷方式已不存在')

  const captured = await captureFavicon(target.id, target.url, fallbackFavIconUrl)

  return withShortcutsLock(async () => {
    const current = await loadShortcuts()
    const still = current.find(item => item.id === id)
    if (!still || still.url !== target.url) throw new Error('快捷方式已不存在')

    const record: AssetRecord = { ...captured, key: `icon:${id}` }
    await putAsset(record)
    const updatedAt = Date.now()
    const next = current.map(item =>
      item.id === id ? { ...item, iconKey: record.key, updatedAt } : item
    )
    await saveShortcuts(next)
    const shortcut = next.find(item => item.id === id)
    if (!shortcut) throw new Error('快捷方式已不存在')
    return { shortcut, shortcuts: next }
  })
}

export async function deleteFavoriteById(id: string): Promise<Shortcut[]> {
  const next = await withShortcutsLock(async () => {
    const current = await loadShortcuts()
    const updated = removeShortcut(id, current)
    await saveShortcuts(updated)
    return updated
  })
  try {
    await deleteAsset(`icon:${id}`)
  } catch (error) {
    console.warn('图标资产将在下次启动时清理', error)
  }
  return next
}
