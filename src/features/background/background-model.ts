import { defaultSettings, PRESET_IDS, type BackgroundFit, type ResolvedTheme, type Settings } from '../../types'
import { processBackgroundFile } from '../../shared/images'
import { createObjectUrl, revokeObjectUrls } from '../../shared/object-urls'
import { deleteAsset, getAsset, putAsset } from '../../storage/assets'
import { saveSettings } from '../../storage/local'

const BACKGROUND_SCOPE = 'page-background'
let backgroundVersion = 0

function wallpaperElements(): { wallpaper: HTMLElement; overlay: HTMLElement } {
  const wallpaper = document.querySelector<HTMLElement>('#wallpaper')
  const overlay = document.querySelector<HTMLElement>('#wallpaper-overlay')
  if (!wallpaper || !overlay) throw new Error('缺少背景显示元素')
  return { wallpaper, overlay }
}

function presetUrl(presetId: string): string {
  const safeId = PRESET_IDS.includes(presetId as typeof PRESET_IDS[number]) ? presetId : 'morning-forest'
  return `/backgrounds/${safeId}.svg`
}

export async function applyBackground(settings: Settings, resolvedTheme: ResolvedTheme): Promise<void> {
  const version = ++backgroundVersion
  const { wallpaper, overlay } = wallpaperElements()
  revokeObjectUrls(BACKGROUND_SCOPE)
  let imageUrl = presetUrl(settings.background.presetId)
  if (settings.background.type === 'image' && settings.background.imageKey) {
    const record = await getAsset(settings.background.imageKey)
    if (version !== backgroundVersion) return
    if (record) imageUrl = createObjectUrl(BACKGROUND_SCOPE, record.blob)
  }
  wallpaper.style.backgroundImage = `url("${imageUrl}")`
  wallpaper.style.backgroundPosition = 'center'
  const fitStyles = {
    cover: { backgroundSize: 'cover', backgroundRepeat: 'no-repeat' },
    contain: { backgroundSize: 'contain', backgroundRepeat: 'no-repeat' },
    tile: { backgroundSize: 'auto', backgroundRepeat: 'repeat' }
  } as const
  Object.assign(wallpaper.style, fitStyles[settings.background.fit])
  const overlayValue = settings.background.overlay ?? (resolvedTheme === 'dark' ? 24 : 12)
  const alpha = Math.max(0, Math.min(70, overlayValue)) / 100
  overlay.style.background = resolvedTheme === 'dark'
    ? `rgba(5, 22, 19, ${alpha})`
    : `rgba(238, 242, 228, ${alpha})`
}

async function cleanupAsset(key: string | null, label: string): Promise<void> {
  if (!key) return
  try {
    await deleteAsset(key)
  } catch (error) {
    console.warn(`${label}将在下次启动时清理`, error)
  }
}

export async function replaceBackground(file: File, current: Settings, onPreview?: (next: Settings) => Promise<void>): Promise<Settings> {
  const key = `background:${crypto.randomUUID()}`
  const record = await processBackgroundFile(file, key)
  await putAsset(record)
  const oldImageKey = current.background.type === 'image' ? current.background.imageKey : null
  const next = structuredClone(current)
  next.background = {
    ...current.background,
    type: 'image',
    imageKey: key
  }
  try {
    await onPreview?.(next)
    await saveSettings(next)
  } catch (error) {
    await cleanupAsset(key, '未引用背景')
    throw error
  }
  await cleanupAsset(oldImageKey, '旧背景')
  return next
}

export async function selectPreset(presetId: string, current: Settings): Promise<Settings> {
  if (!PRESET_IDS.includes(presetId as typeof PRESET_IDS[number])) throw new Error('未知背景预设')
  const next = structuredClone(current)
  next.background.type = 'preset'
  next.background.presetId = presetId
  next.background.imageKey = null
  const oldImageKey = current.background.type === 'image' ? current.background.imageKey : null
  await saveSettings(next)
  await cleanupAsset(oldImageKey, '旧背景')
  return next
}

export async function updateBackgroundDisplay(current: Settings, fit?: BackgroundFit, overlay?: number): Promise<Settings> {
  const next = structuredClone(current)
  if (fit) next.background.fit = fit
  if (overlay !== undefined) {
    if (!Number.isFinite(overlay) || overlay < 0 || overlay > 70) throw new Error('遮罩范围为 0–70%')
    next.background.overlay = overlay
  }
  await saveSettings(next)
  return next
}

export async function resetBackground(current: Settings): Promise<Settings> {
  const next = structuredClone(current)
  next.background = structuredClone(defaultSettings().background)
  const oldImageKey = current.background.type === 'image' ? current.background.imageKey : null
  await saveSettings(next)
  await cleanupAsset(oldImageKey, '旧背景')
  return next
}
