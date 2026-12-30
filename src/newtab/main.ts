import '../styles/tokens.css'
import '../styles/base.css'
import '../styles/components.css'
import '../styles/bookmarks.css'
import '../styles/search.css'
import { defaultSettings, type AssetRecord, type SearchEngine, type Settings, type Shortcut, type ThemeMode } from '../types'
import type { BackgroundFit } from '../types'
import { loadAppData, loadSettings, loadShortcuts, saveSettings, saveShortcuts, SHORTCUTS_KEY } from '../storage/local'
import { deleteAsset, putAsset, reconcileAssets } from '../storage/assets'
import { applyTheme, resolveTheme, watchSystemTheme } from '../features/theme/theme'
import { bindThemeControls, syncThemeControls } from '../features/theme/theme-controls'
import { applyBackground, replaceBackground, resetBackground, selectPreset, updateBackgroundDisplay } from '../features/background/background-model'
import { bindBackgroundControls, syncBackgroundControls } from '../features/background/background-controls'
import { createShortcut, removeShortcut, updateShortcut, type ShortcutInput } from '../features/shortcuts/shortcut-model'
import { withShortcutsLock } from '../features/shortcuts/shortcut-repository'
import { bindShortcutGrid, bindShortcutOrdering, renderShortcuts, setManagementMode } from '../features/shortcuts/shortcut-grid'
import { bindShortcutDialog, openShortcutDialog } from '../features/shortcuts/shortcut-dialog'
import { moveShortcut } from '../features/shortcuts/shortcut-ordering'
import { readDefaultSites } from '../features/shortcuts/default-sites'
import { bindIconControls, captureFavicon, hydrateShortcutIcons, prepareDialogIcon, processIconFile } from '../features/shortcuts/shortcut-icons'
import { initializeBookmarks } from '../features/bookmarks/bookmarks'
import { initializeSearch, syncSearchControls } from '../features/search/search'
import { bindSearchSettingsControls, syncSearchSettingsControls } from '../features/search/search-controls'
import { revokeAllObjectUrls } from '../shared/object-urls'
import { parseShortcuts } from '../shared/validation'

function createSerialQueue() {
  let tail = Promise.resolve()
  return async function run<T>(operation: () => Promise<T>): Promise<T> {
    const previous = tail
    let release = (): void => {}
    tail = new Promise<void>(resolve => { release = resolve })
    await previous
    try {
      return await operation()
    } finally {
      release()
    }
  }
}

const serializeSettings = createSerialQueue()
const iconTasks = new Map<string, Promise<void>>()
const shortcutGenerations = new Map<string, number>()
let currentSettings = defaultSettings()
let currentShortcuts: Shortcut[] = []
let storageReady = false
let pendingTheme: ThemeMode | null = null
let toastTimer = 0

function showToast(message: string): void {
  const toast = document.querySelector<HTMLElement>('#toast')
  if (!toast) return
  window.clearTimeout(toastTimer)
  toast.textContent = message
  toast.hidden = false
  toastTimer = window.setTimeout(() => { toast.hidden = true }, 4000)
}

function assertStorageReady(): void {
  if (!storageReady) throw new Error('本地数据尚未成功读取，请重新打开新标签页后再修改。')
}

function generationFor(id: string): number {
  return shortcutGenerations.get(id) ?? 0
}

function invalidateIconTasks(id: string): void {
  shortcutGenerations.set(id, generationFor(id) + 1)
}

function render(): void {
  const grid = document.querySelector<HTMLElement>('#shortcut-grid')
  if (!grid) return
  renderShortcuts(grid, currentShortcuts)
  const add = document.querySelector<HTMLButtonElement>('#add-button')
  const manage = document.querySelector<HTMLButtonElement>('#manage-button')
  if (add && !storageReady) add.disabled = true
  if (manage) manage.disabled = !storageReady
  void hydrateShortcutIcons(currentShortcuts).catch(error => console.warn('图标渲染失败', error))
}

async function previewBackground(settings: Settings): Promise<void> {
  const theme = resolveTheme(currentSettings.theme)
  await applyBackground(settings, theme)
  syncBackgroundControls(settings, theme)
}

async function refreshBackground(): Promise<void> {
  await previewBackground(currentSettings)
}

async function changeBackground(next: Settings): Promise<void> {
  currentSettings = next
  await refreshBackground()
}

function sameShortcuts(a: Shortcut[], b: Shortcut[]): boolean {
  return a.length === b.length && a.every((item, index) => {
    const other = b[index]
    return other !== undefined &&
      item.id === other.id &&
      item.title === other.title &&
      item.url === other.url &&
      item.iconKey === other.iconKey &&
      item.order === other.order &&
      item.updatedAt === other.updatedAt
  })
}

async function commitIcon(
  record: AssetRecord,
  expectedUrl: string,
  expectedGeneration: number,
  onlyIfMissing = false
): Promise<boolean> {
  return withShortcutsLock(async () => {
    assertStorageReady()
    const id = record.key.slice('icon:'.length)
    const latest = await loadShortcuts()
    const current = latest.find(item => item.id === id)
    if (!current || current.url !== expectedUrl || generationFor(id) !== expectedGeneration) return false
    if (onlyIfMissing && current.iconKey !== null) return false
    await putAsset(record)
    const updatedAt = Date.now()
    const next = latest.map(item => item.id === id ? { ...item, iconKey: record.key, updatedAt } : item)
    await saveShortcuts(next)
    currentShortcuts = next
    render()
    return true
  })
}

function persistFavicon(id: string, url: string, onlyIfMissing = false): Promise<void> {
  const taskKey = `${id}:${url}:${onlyIfMissing ? 'auto' : 'manual'}`
  const active = iconTasks.get(taskKey)
  if (active) return active
  const task = (async () => {
    assertStorageReady()
    const before = currentShortcuts.find(item => item.id === id)
    if (!before || before.url !== url) return
    if (onlyIfMissing && before.iconKey !== null) return
    const generation = generationFor(id)
    const record = await captureFavicon(id, url)
    const saved = await commitIcon(record, url, generation, onlyIfMissing)
    if (saved) await prepareDialogIcon(currentShortcuts.find(item => item.id === id) ?? null)
  })()
  iconTasks.set(taskKey, task)
  task.finally(() => {
    if (iconTasks.get(taskKey) === task) iconTasks.delete(taskKey)
  }).catch(() => undefined)
  return task
}

async function refreshIcon(id: string): Promise<void> {
  const shortcut = currentShortcuts.find(item => item.id === id)
  if (!shortcut) throw new Error('快捷方式已不存在')
  await persistFavicon(id, shortcut.url, false)
}

async function uploadIcon(id: string, file: File): Promise<void> {
  assertStorageReady()
  const shortcut = currentShortcuts.find(item => item.id === id)
  if (!shortcut) throw new Error('请先保存网站，再上传图标')
  const generation = generationFor(id)
  const record = await processIconFile(file, id)
  const saved = await commitIcon(record, shortcut.url, generation)
  if (saved) await prepareDialogIcon(currentShortcuts.find(item => item.id === id) ?? null)
}

async function commitTheme(mode: ThemeMode): Promise<void> {
  const previous = currentSettings
  const next = structuredClone(currentSettings)
  next.theme = mode
  pendingTheme = mode
  applyTheme(mode)
  syncThemeControls(mode)
  let saved = false
  try {
    await saveSettings(next)
    saved = true
  } catch (error) {
    currentSettings = previous
    console.error('主题保存失败', error)
    showToast('主题未能保存，请重试。')
  } finally {
    if (pendingTheme === mode) pendingTheme = null
  }
  currentSettings = saved ? next : previous
  applyTheme(currentSettings.theme)
  syncThemeControls(currentSettings.theme)
  try {
    await refreshBackground()
  } catch (error) {
    console.error('背景预览失败', error)
    showToast(saved ? '主题已保存，背景预览暂时失败。' : '主题已恢复，背景预览暂时失败。')
  }
}

async function changeTheme(mode: ThemeMode): Promise<void> {
  await serializeSettings(() => commitTheme(mode))
}

async function changeSearchEngine(engine: SearchEngine): Promise<void> {
  await serializeSettings(async () => {
    assertStorageReady()
    const next = structuredClone(currentSettings)
    next.searchEngine = engine
    await saveSettings(next)
    currentSettings = next
  })
}

async function changeSearchHistoryEnabled(enabled: boolean): Promise<void> {
  await serializeSettings(async () => {
    assertStorageReady()
    const next = structuredClone(currentSettings)
    next.searchHistoryEnabled = enabled
    await saveSettings(next)
    currentSettings = next
  })
}

async function changeSearchSuggestionsRequestedState(enabled: boolean): Promise<void> {
  await serializeSettings(async () => {
    assertStorageReady()
    if (currentSettings.searchSuggestionsEnabled !== enabled) {
      const next = structuredClone(currentSettings)
      next.searchSuggestionsEnabled = enabled
      await saveSettings(next)
      currentSettings = next
    }
    syncSearchSettingsControls(currentSettings, searchFeature.historyStore.getEntries().length)
  })
}

async function commitShortcutSave(id: string | null, input: ShortcutInput): Promise<void> {
  assertStorageReady()
  const latest = await loadShortcuts()
  const previous = id ? latest.find(item => item.id === id) : null
  const next = id ? updateShortcut(id, input, latest) : createShortcut(input, latest)
  await saveShortcuts(next)
  if (id) invalidateIconTasks(id)
  currentShortcuts = next
  render()
  const saved = next.find(item => item.id === (id ?? next[next.length - 1]?.id))
  if (saved) {
    window.dispatchEvent(new CustomEvent('startly:shortcut-saved', {
      detail: { id: saved.id, url: saved.url, iconKey: saved.iconKey, urlChanged: !previous || previous.url !== saved.url }
    }))
  }
}

async function saveShortcut(id: string | null, input: ShortcutInput): Promise<void> {
  await withShortcutsLock(() => commitShortcutSave(id, input))
}

async function commitShortcutDelete(id: string): Promise<void> {
  assertStorageReady()
  const latest = await loadShortcuts()
  const next = removeShortcut(id, latest)
  await saveShortcuts(next)
  invalidateIconTasks(id)
  currentShortcuts = next
  render()
  try {
    await deleteAsset(`icon:${id}`)
  } catch (error) {
    console.warn('图标资产将在下次启动时清理', error)
  }
}

async function deleteShortcut(id: string): Promise<void> {
  await withShortcutsLock(() => commitShortcutDelete(id))
}

async function reorderShortcut(id: string, targetIndex: number): Promise<void> {
  await withShortcutsLock(async () => {
    assertStorageReady()
    const latest = await loadShortcuts()
    const next = moveShortcut(latest, id, targetIndex)
    await saveShortcuts(next)
    currentShortcuts = next
    render()
  })
}

async function syncDefaultSites(): Promise<void> {
  const result = await withShortcutsLock(async () => {
    assertStorageReady()
    const latest = await loadShortcuts()
    const imported = await readDefaultSites(latest)
    if (imported.addedItems.length > 0) {
      await saveShortcuts(imported.shortcuts)
      currentShortcuts = imported.shortcuts
      render()
      for (const shortcut of imported.addedItems) {
        window.dispatchEvent(new CustomEvent('startly:shortcut-saved', {
          detail: { id: shortcut.id, url: shortcut.url, iconKey: null, urlChanged: true }
        }))
      }
    }
    return imported
  })
  let message = `同步完成：新增 ${result.addedItems.length} 个，跳过 ${result.skipped} 个。`
  if (result.overflow > 0) message += `另有 ${result.overflow} 个因达到 100 个上限未导入。`
  showToast(message)
}

function bindDialogs(): void {
  const settings = document.querySelector<HTMLDialogElement>('#settings-dialog')
  const open = document.querySelector<HTMLButtonElement>('#settings-button')
  const close = document.querySelector<HTMLButtonElement>('#close-settings')
  const done = document.querySelector<HTMLButtonElement>('#done-settings')
  open?.addEventListener('click', () => {
    syncBackgroundControls(currentSettings, resolveTheme(currentSettings.theme))
    syncSearchSettingsControls(currentSettings, searchFeature.historyStore.getEntries().length)
    settings?.showModal()
  })
  close?.addEventListener('click', () => settings?.close())
  done?.addEventListener('click', () => settings?.close())

  bindShortcutDialog({
    onSave: saveShortcut,
    onDelete: deleteShortcut,
    onMove: reorderShortcut,
    getShortcuts: () => currentShortcuts,
    notify: showToast
  })
  bindIconControls({ onRefresh: refreshIcon, onUpload: uploadIcon, notify: showToast })
  document.querySelector<HTMLButtonElement>('#add-button')?.addEventListener('click', () => void prepareDialogIcon(null))
  bindBackgroundControls({
    getSettings: () => currentSettings,
    onPreview: previewBackground,
    onPreset: presetId => serializeSettings(async () => {
      assertStorageReady()
      await changeBackground(await selectPreset(presetId, currentSettings))
    }),
    onUpload: file => serializeSettings(async () => {
      assertStorageReady()
      await changeBackground(await replaceBackground(file, currentSettings, previewBackground))
    }),
    onDisplay: (fit?: BackgroundFit, overlay?: number) => serializeSettings(async () => {
      assertStorageReady()
      await changeBackground(await updateBackgroundDisplay(currentSettings, fit, overlay))
    }),
    onReset: () => serializeSettings(async () => {
      assertStorageReady()
      await changeBackground(await resetBackground(currentSettings))
    }),
    notify: showToast
  })
  const syncButton = document.querySelector<HTMLButtonElement>('#sync-default-sites')
  syncButton?.addEventListener('click', async () => {
    syncButton.disabled = true
    try {
      await syncDefaultSites()
    } catch (error) {
      console.error('默认标签收藏同步失败', error)
      showToast(error instanceof Error ? error.message : '同步失败，现有快捷方式未受影响。')
    } finally {
      syncButton.disabled = false
    }
  })
}

async function bootstrap(): Promise<void> {
  const app = document.querySelector<HTMLElement>('#app')
  try {
    const { shortcuts, settings } = await loadAppData()
    currentShortcuts = shortcuts
    currentSettings = settings
    storageReady = true
    applyTheme(currentSettings.theme)
    syncThemeControls(currentSettings.theme)
    render()
    try {
      await withShortcutsLock(async () => {
        const [latestShortcuts, latestSettings] = await Promise.all([loadShortcuts(), loadSettings()])
        await reconcileAssets(latestShortcuts, latestSettings)
      })
    } catch (error) {
      console.warn('本地资产对账未完成', error)
    }
  } catch (error) {
    storageReady = false
    currentSettings = defaultSettings()
    currentShortcuts = []
    applyTheme('system')
    render()
    console.error('Startly 元数据初始化失败', error)
    showToast('本地数据读取失败，已阻止覆盖现有数据。请重新打开新标签页。')
  }
  try {
    await refreshBackground()
  } catch (error) {
    console.error('背景恢复失败', error)
    const fallback = structuredClone(currentSettings)
    fallback.background.type = 'preset'
    fallback.background.imageKey = null
    try {
      await applyBackground(fallback, resolveTheme(currentSettings.theme))
      showToast('自定义背景暂时无法读取，已临时使用预设背景；你的快捷方式未受影响。')
    } catch (fallbackError) {
      console.error('预设背景恢复失败', fallbackError)
    }
  } finally {
    if (app) app.hidden = false
  }
}

const grid = document.querySelector<HTMLElement>('#shortcut-grid')
let managing = false
if (grid) {
  bindShortcutGrid(grid, id => {
    const shortcut = currentShortcuts.find(item => item.id === id)
    if (shortcut) {
      openShortcutDialog(shortcut)
      void prepareDialogIcon(shortcut)
    }
  })
  bindShortcutOrdering(grid, { getShortcuts: () => currentShortcuts, onMove: reorderShortcut, notify: showToast })
  document.querySelector<HTMLButtonElement>('#manage-button')?.addEventListener('click', () => {
    managing = !managing
    setManagementMode(grid, managing)
  })
}
bindDialogs()
initializeBookmarks()
const searchFeature = initializeSearch({
  getEngine: () => currentSettings.searchEngine,
  onEngineChange: changeSearchEngine,
  notify: showToast,
  isHistoryEnabled: () => currentSettings.searchHistoryEnabled,
  getSuggestionsRequestedState: () => currentSettings.searchSuggestionsEnabled,
  onSuggestionsRequestedStateChange: changeSearchSuggestionsRequestedState,
  onHistoryCountChange: count => syncSearchSettingsControls(currentSettings, count)
})
bindSearchSettingsControls({
  onHistoryEnabledChange: changeSearchHistoryEnabled,
  onSuggestionsEnabledChange: enabled => searchFeature.suggestionService.setEnabled(enabled).then(() => {
    searchFeature.suggestionService.isAvailable()
  }),
  onClearHistory: () => searchFeature.historyStore.clear(),
  notify: showToast,
  sync: () => {
    syncSearchSettingsControls(currentSettings, searchFeature.historyStore.getEntries().length)
    searchFeature.refreshSuggestionsAvailability()
  }
})
bindThemeControls(changeTheme)
window.addEventListener('startly:shortcut-saved', event => {
  const detail = (event as CustomEvent<{ id: string; url: string; iconKey: string | null; urlChanged: boolean }>).detail
  if (!detail.urlChanged && detail.iconKey) return
  void persistFavicon(detail.id, detail.url, true).catch(error => console.warn('自动图标获取失败', error))
})
window.addEventListener('startly:theme-change', () => {
  void refreshBackground().catch(error => console.warn('系统主题背景更新失败', error))
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[SHORTCUTS_KEY] || !storageReady) return
  const incoming = parseShortcuts(changes[SHORTCUTS_KEY].newValue)
  if (sameShortcuts(currentShortcuts, incoming)) return
  const incomingById = new Map(incoming.map(item => [item.id, item]))
  for (const prev of currentShortcuts) {
    const nextItem = incomingById.get(prev.id)
    if (!nextItem || nextItem.url !== prev.url) invalidateIconTasks(prev.id)
  }
  currentShortcuts = incoming
  render()
  for (const shortcut of currentShortcuts) {
    if (!shortcut.iconKey) {
      void persistFavicon(shortcut.id, shortcut.url, true).catch(error => console.warn('跨页同步补取图标失败', error))
    }
  }
})
const stopWatchingTheme = watchSystemTheme(() => pendingTheme ?? currentSettings.theme)
window.addEventListener('pagehide', () => {
  stopWatchingTheme()
  revokeAllObjectUrls()
}, { once: true })
await bootstrap()
syncSearchControls(currentSettings.searchEngine)
await searchFeature.initializeStores(storageReady)
syncSearchSettingsControls(currentSettings, searchFeature.historyStore.getEntries().length)
if (storageReady) {
  for (const shortcut of currentShortcuts) {
    if (!shortcut.iconKey) {
      void persistFavicon(shortcut.id, shortcut.url, true).catch(error => console.warn('启动补取图标失败', error))
    }
  }
}
