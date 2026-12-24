import type { Shortcut } from '../../types'
import { normalizeHttpUrl, titleFromUrl } from '../../shared/validation'
import { processIconBlob, processIconFile } from '../../shared/images'
import { createObjectUrl, revokeObjectUrls } from '../../shared/object-urls'
import { getAsset } from '../../storage/assets'
import { getOpenShortcutId, setIconStatus, updateDialogIcon } from './shortcut-dialog'

const ICON_SCOPE = 'shortcut-icons'
const DIALOG_SCOPE = 'dialog-icon'
let hydrationVersion = 0

export function faviconUrl(pageUrl: string): string {
  const url = new URL(chrome.runtime.getURL('/_favicon/'))
  url.searchParams.set('pageUrl', pageUrl)
  url.searchParams.set('size', '256')
  return url.toString()
}

export async function captureFavicon(shortcutId: string, pageUrl: string) {
  const response = await fetch(faviconUrl(pageUrl), { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`图标请求失败：${response.status}`)
  const sourceBlob = await response.blob()
  return processIconBlob(sourceBlob, shortcutId)
}

export { processIconFile }

export async function resolveAssetUrl(key: string | null, scope = 'shared'): Promise<string | null> {
  if (!key) return null
  const record = await getAsset(key)
  return record ? createObjectUrl(scope, record.blob) : null
}

function setImage(icon: HTMLElement, url: string, title: string): void {
  const image = document.createElement('img')
  image.alt = ''
  image.src = url
  image.addEventListener('error', () => {
    icon.replaceChildren()
    icon.textContent = Array.from(title.trim())[0]?.toUpperCase() ?? 'S'
  }, { once: true })
  icon.replaceChildren(image)
}

export async function hydrateShortcutIcons(shortcuts: Shortcut[]): Promise<void> {
  const version = ++hydrationVersion
  revokeObjectUrls(ICON_SCOPE)
  await Promise.all(shortcuts.map(async shortcut => {
    if (!shortcut.iconKey) return
    const record = await getAsset(shortcut.iconKey)
    if (!record || version !== hydrationVersion) return
    const card = document.querySelector<HTMLElement>(`[data-id="${CSS.escape(shortcut.id)}"]`)
    const icon = card?.querySelector<HTMLElement>('.site-icon')
    if (!icon || icon.dataset.iconKey !== shortcut.iconKey) return
    setImage(icon, createObjectUrl(ICON_SCOPE, record.blob), shortcut.title)
  }))
}

export async function prepareDialogIcon(shortcut: Shortcut | null): Promise<void> {
  const upload = document.querySelector<HTMLButtonElement>('#upload-icon')
  const refresh = document.querySelector<HTMLButtonElement>('#refresh-icon')
  if (upload) upload.disabled = !shortcut
  if (refresh) refresh.disabled = false
  revokeObjectUrls(DIALOG_SCOPE)
  if (!shortcut?.iconKey) return
  try {
    const url = await resolveAssetUrl(shortcut.iconKey, DIALOG_SCOPE)
    if (getOpenShortcutId() === shortcut.id && url) updateDialogIcon(url, shortcut.title)
  } catch {
    if (getOpenShortcutId() === shortcut.id) {
      updateDialogIcon(null, shortcut.title)
      setIconStatus('本地图标暂时无法读取，可重新获取或上传。')
    }
  }
}

interface IconControlHandlers {
  onRefresh: (id: string, url: string) => Promise<void>
  onUpload: (id: string, file: File) => Promise<void>
  notify: (message: string) => void
}

export function bindIconControls(handlers: IconControlHandlers): void {
  const dialog = document.querySelector<HTMLDialogElement>('#shortcut-dialog')
  const urlInput = document.querySelector<HTMLInputElement>('#site-url')
  const nameInput = document.querySelector<HTMLInputElement>('#site-name')
  const fileInput = document.querySelector<HTMLInputElement>('#icon-file')
  const upload = document.querySelector<HTMLButtonElement>('#upload-icon')
  const refresh = document.querySelector<HTMLButtonElement>('#refresh-icon')
  if (!dialog || !urlInput || !nameInput || !fileInput || !upload || !refresh) return
  const urlField = urlInput
  const nameField = nameInput

  function previewFromUrl(): void {
    try {
      const normalizedUrl = normalizeHttpUrl(urlField.value)
      if (!nameField.value.trim()) nameField.value = titleFromUrl(normalizedUrl)
      updateDialogIcon(faviconUrl(normalizedUrl), nameField.value)
      setIconStatus('图标预览来自网站，保存快捷方式后会保存到本地。')
    } catch {
      setIconStatus('请输入有效的网站地址后再获取图标。')
    }
  }

  urlInput.addEventListener('blur', previewFromUrl)
  upload.addEventListener('click', () => fileInput.click())
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    const id = getOpenShortcutId()
    if (!file || !id) return
    upload.disabled = true
    setIconStatus('正在处理图标…')
    try {
      await handlers.onUpload(id, file)
      setIconStatus('图标已保存到本地。')
    } catch (error) {
      handlers.notify(error instanceof Error ? error.message : '图标处理失败')
      setIconStatus('图标处理失败，请换一张图片重试。')
    } finally {
      fileInput.value = ''
      upload.disabled = false
    }
  })
  refresh.addEventListener('click', async () => {
    const id = getOpenShortcutId()
    if (!id) {
      previewFromUrl()
      return
    }
    refresh.disabled = true
    setIconStatus('正在重新获取图标…')
    try {
      await handlers.onRefresh(id, urlInput.value)
      setIconStatus('图标已保存到本地。')
    } catch (error) {
      handlers.notify(error instanceof Error ? error.message : '图标获取失败')
      setIconStatus('获取失败，保留现有图标。')
    } finally {
      refresh.disabled = false
    }
  })
  dialog.addEventListener('close', () => revokeObjectUrls(DIALOG_SCOPE))
}
