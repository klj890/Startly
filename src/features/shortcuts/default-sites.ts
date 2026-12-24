import type { Shortcut } from '../../types'
import { normalizeHttpUrl, titleFromUrl } from '../../shared/validation'
import { createShortcut } from './shortcut-model'
import { MAX_SHORTCUTS } from '../../types'

export interface DefaultSiteImportResult {
  shortcuts: Shortcut[]
  addedItems: Shortcut[]
  skipped: number
  overflow: number
}

export async function readDefaultSites(current: Shortcut[]): Promise<DefaultSiteImportResult> {
  const sites = await chrome.topSites.get()
  let shortcuts = [...current]
  const existingUrls = new Set(current.map(item => normalizeHttpUrl(item.url)))
  const addedItems: Shortcut[] = []
  let skipped = 0
  let overflow = 0

  for (const site of sites) {
    try {
      const url = normalizeHttpUrl(site.url)
      if (existingUrls.has(url)) {
        skipped += 1
        continue
      }
      if (shortcuts.length >= MAX_SHORTCUTS) {
        overflow += 1
        continue
      }
      const rawTitle = site.title.trim() || titleFromUrl(url)
      const title = Array.from(rawTitle).slice(0, 80).join('')
      const before = shortcuts
      shortcuts = createShortcut({ title, url }, shortcuts)
      const added = shortcuts[shortcuts.length - 1]
      if (before === shortcuts || !added) throw new Error('快捷方式未创建')
      existingUrls.add(url)
      addedItems.push(added)
    } catch {
      skipped += 1
    }
  }
  return { shortcuts, addedItems, skipped, overflow }
}
