import { MAX_SHORTCUTS, type Shortcut } from '../../types'
import { normalizeHttpUrl, normalizeTitle } from '../../shared/validation'

export interface ShortcutInput {
  title: string
  url: string
}

export function createShortcut(input: ShortcutInput, current: Shortcut[]): Shortcut[] {
  if (current.length >= MAX_SHORTCUTS) throw new Error('最多保存 100 个网站，请删除不再使用的快捷方式')
  const now = Date.now()
  const shortcut: Shortcut = {
    id: crypto.randomUUID(),
    title: normalizeTitle(input.title),
    url: normalizeHttpUrl(input.url),
    iconKey: null,
    order: current.length,
    createdAt: now,
    updatedAt: now
  }
  return [...current, shortcut]
}

export function updateShortcut(id: string, input: ShortcutInput, current: Shortcut[]): Shortcut[] {
  const existing = current.find(item => item.id === id)
  if (!existing) throw new Error('这个快捷方式已不存在')
  const url = normalizeHttpUrl(input.url)
  return current.map(item => item.id === id ? {
    ...item,
    title: normalizeTitle(input.title),
    url,
    iconKey: item.url === url ? item.iconKey : null,
    updatedAt: Date.now()
  } : item)
}

export function removeShortcut(id: string, current: Shortcut[]): Shortcut[] {
  if (!current.some(item => item.id === id)) throw new Error('这个快捷方式已不存在')
  return current.filter(item => item.id !== id).map((item, order) => ({ ...item, order }))
}
