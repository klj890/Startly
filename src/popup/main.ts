import '../styles/tokens.css'
import '../styles/popup.css'
import { defaultSettings, MAX_SHORTCUTS, type Shortcut, type ThemeMode } from '../types'
import { applyTheme, watchSystemTheme } from '../features/theme/theme'
import {
  deleteFavoriteById,
  findShortcutByUrl,
  refreshFavoriteIcon,
  sanitizeTabTitle,
  saveOrUpdateFavorite
} from '../features/shortcuts/shortcut-repository'
import { faviconUrl } from '../shared/favicon'
import { createObjectUrl, revokeAllObjectUrls, revokeObjectUrls } from '../shared/object-urls'
import { normalizeHttpUrl, normalizeTitle } from '../shared/validation'
import { getAsset } from '../storage/assets'
import { loadSettings, loadShortcuts } from '../storage/local'

const ICON_SCOPE = 'popup-icon'

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`缺少界面元素：${selector}`)
  return element
}

const badge = required<HTMLElement>('#popup-badge')
const unsupportedView = required<HTMLElement>('#unsupported-view')
const form = required<HTMLFormElement>('#favorite-form')
const iconBox = required<HTMLElement>('#popup-icon')
const hostLabel = required<HTMLElement>('#popup-host')
const urlLabel = required<HTMLElement>('#popup-url')
const iconHint = required<HTMLElement>('#popup-icon-hint')
const titleInput = required<HTMLInputElement>('#favorite-title')
const titleError = required<HTMLElement>('#title-error')
const statusBanner = required<HTMLElement>('#popup-status')
const saveButton = required<HTMLButtonElement>('#save-favorite')
const saveLabel = required<HTMLElement>('#save-favorite-label')
const refreshButton = required<HTMLButtonElement>('#refresh-icon-button')
const removeButton = required<HTMLButtonElement>('#remove-favorite-button')
const openNewtabButton = required<HTMLButtonElement>('#open-newtab-button')
const openNewtabUnsupported = required<HTMLButtonElement>('#open-newtab-unsupported')

let themeMode: ThemeMode = 'system'
let normalizedUrl: string | null = null
let tabTitle: string | undefined
let tabFavIconUrl: string | null = null
let existing: Shortcut | null = null
let totalShortcuts = 0
let busy = false
let previewVersion = 0

function showStatus(message: string, tone: 'neutral' | 'success' | 'error' = 'neutral'): void {
  statusBanner.textContent = message
  statusBanner.dataset.tone = tone
  statusBanner.hidden = false
}

function clearStatus(): void {
  statusBanner.hidden = true
  statusBanner.textContent = ''
}

function setSaveIcon(symbol: 'i-plus' | 'i-check'): void {
  const use = saveButton.querySelector('use')
  if (use) use.setAttribute('href', `#${symbol}`)
}

function setFallbackLetter(title: string): void {
  iconBox.replaceChildren()
  iconBox.textContent = Array.from(title.trim())[0]?.toUpperCase() ?? 'S'
}

function renderIconImage(primaryUrl: string, title: string, secondaryUrl: string | null = null): void {
  const image = document.createElement('img')
  image.alt = ''
  image.src = primaryUrl
  image.addEventListener('error', () => {
    if (secondaryUrl && secondaryUrl !== primaryUrl) {
      renderIconImage(secondaryUrl, title, null)
      return
    }
    setFallbackLetter(title)
  }, { once: true })
  iconBox.replaceChildren(image)
}

async function renderPreviewIcon(title: string): Promise<void> {
  if (!normalizedUrl) return
  const version = ++previewVersion
  const localDataFallback = tabFavIconUrl?.startsWith('data:image/') ? tabFavIconUrl : null
  const chromeFavicon = faviconUrl(normalizedUrl)

  if (existing?.iconKey) {
    try {
      const record = await getAsset(existing.iconKey)
      if (version !== previewVersion) return
      if (record) {
        revokeObjectUrls(ICON_SCOPE)
        renderIconImage(createObjectUrl(ICON_SCOPE, record.blob), title, chromeFavicon)
        return
      }
    } catch {
      if (version !== previewVersion) return
      // Fallback to Chrome favicon preview
    }
  }
  if (version !== previewVersion) return
  revokeObjectUrls(ICON_SCOPE)
  renderIconImage(chromeFavicon, title, localDataFallback)
}

function setBusy(nextBusy: boolean): void {
  busy = nextBusy
  titleInput.disabled = nextBusy
  refreshButton.disabled = nextBusy
  removeButton.disabled = nextBusy
  if (nextBusy) {
    saveButton.disabled = true
  } else {
    const atLimit = !existing && totalShortcuts >= MAX_SHORTCUTS
    saveButton.disabled = atLimit
  }
}

function syncViewState(): void {
  if (!normalizedUrl) return
  const atLimit = !existing && totalShortcuts >= MAX_SHORTCUTS
  if (existing) {
    badge.textContent = '已收藏'
    badge.dataset.state = 'saved'
    saveLabel.textContent = '保存更新'
    setSaveIcon('i-check')
    refreshButton.hidden = false
    removeButton.hidden = false
    iconHint.textContent = existing.iconKey ? '已缓存本地图标，可随时更新' : '尚未缓存图标，保存或点击更新图标'
  } else {
    badge.textContent = '未收藏'
    badge.dataset.state = 'unsaved'
    saveLabel.textContent = '加入收藏'
    setSaveIcon('i-plus')
    refreshButton.hidden = true
    removeButton.hidden = true
    iconHint.textContent = '保存时将自动抓取并缓存网站图标'
  }
  saveButton.disabled = busy || atLimit
  if (atLimit) {
    showStatus(`最多保存 ${MAX_SHORTCUTS} 个网站，请前往新标签页删除不再使用的快捷方式。`, 'error')
  }
}

async function openNewTab(): Promise<void> {
  try {
    await chrome.tabs.create({})
    window.close()
  } catch (error) {
    console.error('打开新标签页失败', error)
    showStatus('无法打开新标签页，请重试。', 'error')
  }
}

async function resyncFromStorage(preserveTitle = false): Promise<void> {
  if (!normalizedUrl) return
  try {
    const shortcuts = await loadShortcuts()
    totalShortcuts = shortcuts.length
    existing = findShortcutByUrl(shortcuts, normalizedUrl)
    if (!preserveTitle) {
      titleInput.value = existing ? existing.title : sanitizeTabTitle(tabTitle, normalizedUrl)
    }
    syncViewState()
    await renderPreviewIcon(titleInput.value)
  } catch (error) {
    console.warn('重新同步收藏状态失败', error)
  }
}

async function bootstrap(): Promise<void> {
  applyTheme('system')
  try {
    const settings = await loadSettings()
    themeMode = settings.theme
  } catch {
    themeMode = defaultSettings().theme
  }
  applyTheme(themeMode)

  let activeTab: chrome.tabs.Tab | undefined
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    activeTab = tab
  } catch (error) {
    console.error('读取当前标签页失败', error)
  }

  if (!activeTab?.url) {
    badge.textContent = '不支持'
    badge.dataset.state = 'unsupported'
    unsupportedView.hidden = false
    return
  }

  try {
    normalizedUrl = normalizeHttpUrl(activeTab.url)
  } catch {
    badge.textContent = '不支持'
    badge.dataset.state = 'unsupported'
    unsupportedView.hidden = false
    return
  }

  tabTitle = activeTab.title
  tabFavIconUrl = activeTab.favIconUrl ?? null
  hostLabel.textContent = new URL(normalizedUrl).hostname
  urlLabel.textContent = normalizedUrl

  try {
    const shortcuts = await loadShortcuts()
    totalShortcuts = shortcuts.length
    existing = findShortcutByUrl(shortcuts, normalizedUrl)
  } catch (error) {
    console.error('读取快捷方式失败', error)
    showStatus('本地数据读取失败，请稍后重试。', 'error')
  }

  const initialTitle = existing ? existing.title : sanitizeTabTitle(tabTitle, normalizedUrl)
  titleInput.value = initialTitle
  form.hidden = false
  syncViewState()
  void renderPreviewIcon(initialTitle)
  titleInput.focus()
  titleInput.select()
}

titleInput.addEventListener('input', () => {
  titleError.textContent = ''
  titleInput.setAttribute('aria-invalid', 'false')
})

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (busy || !normalizedUrl) return

  let title = ''
  try {
    title = normalizeTitle(titleInput.value)
  } catch (error) {
    titleError.textContent = error instanceof Error ? error.message : '网站名称无效'
    titleInput.setAttribute('aria-invalid', 'true')
    titleInput.focus()
    return
  }

  titleInput.setAttribute('aria-invalid', 'false')
  clearStatus()
  setBusy(true)
  try {
    const result = await saveOrUpdateFavorite({
      url: normalizedUrl,
      title,
      fallbackFavIconUrl: tabFavIconUrl,
      refreshIcon: existing?.iconKey ? false : 'if-missing',
      updateTitleIfExists: true
    })
    existing = result.shortcut
    totalShortcuts = result.shortcuts.length
    titleInput.value = existing.title
    syncViewState()
    if (result.iconCaptured) {
      await renderPreviewIcon(existing.title)
    }
    if (result.status === 'added') {
      showStatus(
        result.iconCaptured ? '已加入 Startly 收藏，图标已保存。' : '已加入收藏，图标将在打开新标签页时自动补取。',
        'success'
      )
    } else if (result.status === 'updated') {
      showStatus(
        result.iconCaptured ? '已更新收藏与图标，已同步到新标签页。' : '已更新网站名称，已同步到新标签页。',
        'success'
      )
    } else {
      showStatus('当前收藏信息未变化。', 'neutral')
    }
  } catch (error) {
    await resyncFromStorage(true)
    showStatus(error instanceof Error ? error.message : '保存失败，请重试。', 'error')
  } finally {
    setBusy(false)
    titleInput.focus()
  }
})

refreshButton.addEventListener('click', async () => {
  if (busy || !existing) return
  clearStatus()
  setBusy(true)
  try {
    const result = await refreshFavoriteIcon(existing.id, tabFavIconUrl)
    existing = result.shortcut
    totalShortcuts = result.shortcuts.length
    syncViewState()
    await renderPreviewIcon(existing.title)
    showStatus('图标已更新并同步到新标签页。', 'success')
  } catch (error) {
    await resyncFromStorage()
    showStatus(error instanceof Error ? error.message : '图标更新失败，保留现有图标。', 'error')
  } finally {
    setBusy(false)
    if (!refreshButton.hidden) refreshButton.focus()
    else titleInput.focus()
  }
})

removeButton.addEventListener('click', async () => {
  if (busy || !existing || !normalizedUrl) return
  clearStatus()
  setBusy(true)
  try {
    const next = await deleteFavoriteById(existing.id)
    existing = null
    totalShortcuts = next.length
    const restoredTitle = sanitizeTabTitle(tabTitle, normalizedUrl)
    titleInput.value = restoredTitle
    syncViewState()
    await renderPreviewIcon(restoredTitle)
    showStatus('已从新标签页收藏中移除。', 'neutral')
  } catch (error) {
    await resyncFromStorage()
    showStatus(error instanceof Error ? error.message : '移除失败，请重试。', 'error')
  } finally {
    setBusy(false)
    titleInput.focus()
  }
})

openNewtabButton.addEventListener('click', () => void openNewTab())
openNewtabUnsupported.addEventListener('click', () => void openNewTab())

const stopWatchingTheme = watchSystemTheme(() => themeMode)
window.addEventListener('pagehide', () => {
  stopWatchingTheme()
  revokeAllObjectUrls()
}, { once: true })

void bootstrap()
