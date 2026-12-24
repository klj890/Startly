import type { Settings, Shortcut } from '../types'
import { deleteAsset, listAssetKeys } from './db'

export { deleteAsset, getAsset, putAsset } from './db'

export async function reconcileAssets(shortcuts: Shortcut[], settings: Settings): Promise<void> {
  const referenced = new Set(shortcuts.map(item => item.iconKey).filter((key): key is string => key !== null))
  if (settings.background.type === 'image' && settings.background.imageKey) referenced.add(settings.background.imageKey)
  const keys = await listAssetKeys()
  const orphaned = keys.filter(key => (key.startsWith('icon:') || key.startsWith('background:')) && !referenced.has(key))
  await Promise.all(orphaned.map(key => deleteAsset(key)))
}
