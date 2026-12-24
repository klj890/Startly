import type { Shortcut } from '../../types'

export function normalizeOrder(shortcuts: Shortcut[]): Shortcut[] {
  return [...shortcuts].sort((a, b) => a.order - b.order).map((item, order) => ({ ...item, order }))
}

export function moveShortcut(shortcuts: Shortcut[], id: string, targetIndex: number): Shortcut[] {
  const from = shortcuts.findIndex(item => item.id === id)
  if (from < 0) return shortcuts
  const to = Math.max(0, Math.min(targetIndex, shortcuts.length - 1))
  const next = [...shortcuts]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next.map((item, order) => ({ ...item, order }))
}
