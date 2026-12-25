import type { SearchEngine, SearchHistoryEntry } from '../../types'
import { SearchHistoryStore } from './search-history'
import { SearchSuggestionService } from './search-suggestions'
import { createSearchSuggestionPanel } from './search-controls'

const SEARCH_ENGINES: Record<SearchEngine, { action: string; parameter: string }> = {
  google: { action: 'https://www.google.com/search', parameter: 'q' },
  bing: { action: 'https://www.bing.com/search', parameter: 'q' },
  baidu: { action: 'https://www.baidu.com/s', parameter: 'wd' }
}

interface SearchHandlers {
  getEngine: () => SearchEngine
  onEngineChange: (engine: SearchEngine) => Promise<void>
  notify: (message: string) => void
  isHistoryEnabled?: () => boolean
  getSuggestionsRequestedState?: () => boolean
  onSuggestionsRequestedStateChange?: (enabled: boolean) => Promise<void>
  onHistoryCountChange?: (count: number) => void
}

export interface SearchFeatureHandle {
  historyStore: SearchHistoryStore
  suggestionService: SearchSuggestionService
  initializeStores: (includeSuggestions: boolean) => Promise<void>
  refreshSuggestionsAvailability: () => void
}

let onEngineControlSync: ((engine: SearchEngine) => void) | null = null

export function isSearchEngine(value: string): value is SearchEngine {
  return value in SEARCH_ENGINES
}

export function buildSearchUrl(engine: SearchEngine, rawQuery: string): string {
  const query = rawQuery.trim()
  if (!query) throw new Error('请输入搜索内容')
  if (query.length > 500) throw new Error('搜索内容不能超过 500 个字符')
  const config = SEARCH_ENGINES[engine]
  const url = new URL(config.action)
  url.searchParams.set(config.parameter, query)
  return url.toString()
}

export function syncSearchControls(engine: SearchEngine): void {
  const form = document.querySelector<HTMLFormElement>('#web-search-form')
  const select = document.querySelector<HTMLSelectElement>('#search-engine')
  const input = document.querySelector<HTMLInputElement>('#search-query')
  const config = SEARCH_ENGINES[engine]
  if (form) form.action = config.action
  if (select) select.value = engine
  if (input) input.name = config.parameter
  onEngineControlSync?.(engine)
}

export function initializeSearch(handlers: SearchHandlers): SearchFeatureHandle {
  const form = document.querySelector<HTMLFormElement>('#web-search-form')
  const input = document.querySelector<HTMLInputElement>('#search-query')
  const select = document.querySelector<HTMLSelectElement>('#search-engine')
  const submit = document.querySelector<HTMLButtonElement>('#search-submit')
  const popup = document.querySelector<HTMLElement>('#search-suggestions')
  const listbox = document.querySelector<HTMLElement>('#search-suggestions-list')

  let historyEntries: SearchHistoryEntry[] = []
  let remoteSuggestions: string[] = []
  let remoteQuery = ''
  let suggestionsAvailable = false
  let visibleHistory: SearchHistoryEntry[] = []
  let visibleRemote: string[] = []
  let activeIndex = -1
  let inputFocused = false
  let panelSuppressed = false
  let composing = false
  let requestGeneration = 0
  let newTabRequested = false
  let savingEngine = false
  let submitting = false

  const historyStore = new SearchHistoryStore(
    entries => {
      historyEntries = entries
      handlers.onHistoryCountChange?.(entries.length)
      renderPanel()
    },
    message => handlers.notify(message)
  )

  const suggestionService = new SearchSuggestionService({
    getRequestedState: () => handlers.getSuggestionsRequestedState?.() ?? false,
    getEngine: handlers.getEngine,
    onRequestedStateChange: async enabled => {
      if (handlers.onSuggestionsRequestedStateChange) await handlers.onSuggestionsRequestedStateChange(enabled)
    },
    onAvailabilityChange: available => {
      suggestionsAvailable = available
      if (!available) cancelRemoteRequest()
      renderPanel()
    },
    notify: message => handlers.notify(message)
  })

  const panel = popup && listbox && input
    ? createSearchSuggestionPanel(popup, listbox, input, {
      onSelect: (query, openInNewTab) => {
        if (!input || !form) return
        input.value = query
        input.setCustomValidity('')
        newTabRequested = openInNewTab
        form.requestSubmit()
        newTabRequested = false
      },
      onRemoveHistory: id => {
        activeIndex = -1
        void historyStore.remove(id).catch(() => handlers.notify('最近搜索暂时无法删除，请重试。'))
      },
      onClearHistory: () => {
        activeIndex = -1
        void historyStore.clear().catch(() => handlers.notify('最近搜索暂时无法清除，请重试。'))
      }
    })
    : null

  function cancelRemoteRequest(): void {
    requestGeneration++
    suggestionService.cancel()
    remoteSuggestions = []
    remoteQuery = ''
  }

  function renderPanel(): void {
    if (!panel || !input) return
    const query = input.value.trim()
    const lowerQuery = query.toLowerCase()
    const matchingHistory = query
      ? historyEntries.filter(entry => entry.query.toLowerCase().includes(lowerQuery))
      : historyEntries
    const matchingRemote = query.length >= 2 && suggestionsAvailable && remoteQuery === query ? remoteSuggestions : []
    const total = matchingHistory.length + matchingRemote.length
    const shouldOpen = inputFocused && !panelSuppressed && total > 0
    if (!shouldOpen) activeIndex = -1
    else if (activeIndex >= total) activeIndex = total - 1
    visibleHistory = shouldOpen ? matchingHistory : []
    visibleRemote = shouldOpen ? matchingRemote : []
    panel.render({ open: shouldOpen, history: visibleHistory, remote: visibleRemote, activeIndex })
  }

  function requestRemoteForCurrentInput(): void {
    cancelRemoteRequest()
    if (!input || composing || !inputFocused || panelSuppressed) return
    const query = input.value.trim()
    if (query.length < 2 || !suggestionService.isAvailable()) return
    const generation = requestGeneration
    void suggestionService.getSuggestions(query).then(results => {
      if (generation !== requestGeneration || !inputFocused || panelSuppressed || composing) return
      if (input.value.trim() !== query || !suggestionService.isAvailable()) return
      remoteQuery = query
      remoteSuggestions = results
      renderPanel()
    }).catch(() => {})
  }

  onEngineControlSync = () => {
    suggestionsAvailable = suggestionService.isAvailable()
    requestRemoteForCurrentInput()
    renderPanel()
  }

  if (!form || !input || !select || !submit) {
    return {
      historyStore,
      suggestionService,
      initializeStores: async () => {},
      refreshSuggestionsAvailability: () => {}
    }
  }

  input.addEventListener('compositionstart', () => {
    composing = true
    cancelRemoteRequest()
    renderPanel()
  })

  input.addEventListener('compositionend', () => {
    composing = false
    panelSuppressed = false
    activeIndex = -1
    requestRemoteForCurrentInput()
    renderPanel()
  })

  input.addEventListener('focus', () => {
    inputFocused = true
    panelSuppressed = false
    activeIndex = -1
    suggestionsAvailable = suggestionService.isAvailable()
    requestRemoteForCurrentInput()
    renderPanel()
  })

  input.addEventListener('blur', () => {
    inputFocused = false
    activeIndex = -1
    cancelRemoteRequest()
    renderPanel()
  })

  input.addEventListener('input', () => {
    input.setCustomValidity('')
    panelSuppressed = false
    activeIndex = -1
    requestRemoteForCurrentInput()
    renderPanel()
  })

  input.addEventListener('keydown', event => {
    if (event.isComposing || composing || event.keyCode === 229) return

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (savingEngine || !popup) return
      panelSuppressed = false
      if (popup.hidden) {
        renderPanel()
        if (popup.hidden) return
        const total = visibleHistory.length + visibleRemote.length
        activeIndex = event.key === 'ArrowDown' ? 0 : total - 1
      } else {
        const total = visibleHistory.length + visibleRemote.length
        if (total === 0) return
        if (activeIndex < 0) activeIndex = event.key === 'ArrowDown' ? 0 : total - 1
        else activeIndex = (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + total) % total
      }
      renderPanel()
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      panelSuppressed = true
      activeIndex = -1
      cancelRemoteRequest()
      renderPanel()
      return
    }

    if (event.key === 'Tab') {
      panelSuppressed = true
      activeIndex = -1
      cancelRemoteRequest()
      renderPanel()
      return
    }

    if (event.key === 'Delete' && popup && !popup.hidden && activeIndex >= 0 && activeIndex < visibleHistory.length) {
      event.preventDefault()
      const id = visibleHistory[activeIndex].id
      activeIndex = -1
      void historyStore.remove(id).catch(() => handlers.notify('最近搜索暂时无法删除，请重试。'))
      return
    }

    if (event.key !== 'Enter') return
    if (savingEngine) return
    if (popup && !popup.hidden && activeIndex >= 0 && activeIndex < visibleHistory.length + visibleRemote.length) {
      event.preventDefault()
      const selectedQuery = activeIndex < visibleHistory.length
        ? visibleHistory[activeIndex].query
        : visibleRemote[activeIndex - visibleHistory.length]
      input.value = selectedQuery
      input.setCustomValidity('')
      newTabRequested = event.metaKey || event.ctrlKey
      form.requestSubmit()
      newTabRequested = false
      return
    }
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault()
      newTabRequested = true
      form.requestSubmit()
      newTabRequested = false
    }
  })

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (savingEngine || submitting) return
    let url: string
    try {
      url = buildSearchUrl(handlers.getEngine(), input.value)
    } catch (error) {
      const message = error instanceof Error ? error.message : '请输入搜索内容'
      input.setCustomValidity(message)
      input.reportValidity()
      return
    }
    const query = input.value.trim()
    const openInNewTab = newTabRequested
    newTabRequested = false
    submitting = true
    panelSuppressed = true
    activeIndex = -1
    cancelRemoteRequest()
    renderPanel()

    void (async () => {
      const shouldRecord = handlers.isHistoryEnabled ? handlers.isHistoryEnabled() : true
      if (shouldRecord) {
        try {
          await historyStore.record(query)
        } catch (error) {
          console.warn('最近搜索保存失败，继续执行搜索', error)
        }
      }
      if (!openInNewTab) {
        try {
          window.location.assign(url)
        } catch {
          handlers.notify('无法打开搜索结果页，请重试。')
        }
        return
      }
      submit.disabled = true
      try {
        await chrome.tabs.create({ url })
      } catch (error) {
        console.error('搜索标签页打开失败', error)
        handlers.notify('无法在新标签页搜索，请重试。')
      } finally {
        submit.disabled = false
      }
    })().catch(() => {
      handlers.notify('搜索提交失败，请重试。')
    }).finally(() => {
      submitting = false
    })
  })

  select.addEventListener('change', async () => {
    cancelRemoteRequest()
    renderPanel()
    if (!isSearchEngine(select.value) || savingEngine) return
    const engine = select.value
    savingEngine = true
    select.disabled = true
    submit.disabled = true
    try {
      await handlers.onEngineChange(engine)
      syncSearchControls(handlers.getEngine())
    } catch (error) {
      console.error('搜索引擎保存失败', error)
      syncSearchControls(handlers.getEngine())
      handlers.notify('搜索引擎未能保存，请重试。')
    } finally {
      savingEngine = false
      select.disabled = false
      submit.disabled = false
      suggestionsAvailable = suggestionService.isAvailable()
      requestRemoteForCurrentInput()
      renderPanel()
    }
  })

  window.addEventListener('pagehide', () => {
    panelSuppressed = true
    activeIndex = -1
    cancelRemoteRequest()
    renderPanel()
  })

  return {
    historyStore,
    suggestionService,
    async initializeStores(includeSuggestions: boolean) {
      try {
        await historyStore.initialize()
      } catch {
        handlers.notify('最近搜索暂时无法读取，本次将只保留在页面中。')
      }
      if (includeSuggestions) {
        try {
          await suggestionService.initialize()
        } catch {
          console.warn('联网搜索建议初始化失败')
        }
      }
      suggestionsAvailable = suggestionService.isAvailable()
      handlers.onHistoryCountChange?.(historyStore.getEntries().length)
      renderPanel()
    },
    refreshSuggestionsAvailability() {
      suggestionsAvailable = suggestionService.isAvailable()
      renderPanel()
    }
  }
}
