import type { SearchHistoryEntry } from '../../types'

const SVG_NS = 'http://www.w3.org/2000/svg'

export interface SuggestionPanelRenderState {
  open: boolean
  history: SearchHistoryEntry[]
  remote: string[]
  activeIndex: number
}

export interface SuggestionPanelCallbacks {
  onSelect: (query: string, openInNewTab: boolean) => void
  onRemoveHistory: (id: string) => void
  onClearHistory: () => void
}

interface FlatPanelItem {
  kind: 'history' | 'remote'
  id?: string
  query: string
}

function createSvgIcon(symbolId: string, className?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', className ? `icon ${className}` : 'icon')
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS(SVG_NS, 'use')
  use.setAttribute('href', symbolId)
  svg.append(use)
  return svg
}

export function createSearchSuggestionPanel(
  popup: HTMLElement,
  listbox: HTMLElement,
  input: HTMLInputElement,
  callbacks: SuggestionPanelCallbacks
): { render: (state: SuggestionPanelRenderState) => number } {
  let currentItems: FlatPanelItem[] = []

  const preventFocusSteal = (event: Event): void => {
    event.preventDefault()
  }
  popup.addEventListener('pointerdown', preventFocusSteal)
  popup.addEventListener('mousedown', preventFocusSteal)

  listbox.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const actionElement = event.target.closest<HTMLElement>('[data-action]')
    if (!actionElement || !listbox.contains(actionElement)) return
    const action = actionElement.dataset.action
    if (action === 'remove') {
      event.stopPropagation()
      const id = actionElement.dataset.id ?? ''
      if (id) callbacks.onRemoveHistory(id)
      return
    }
    if (action === 'clear') {
      callbacks.onClearHistory()
      return
    }
    if (action === 'select') {
      const index = Number(actionElement.dataset.index)
      const item = currentItems[index]
      if (item) callbacks.onSelect(item.query, event.metaKey || event.ctrlKey)
    }
  })

  function buildGroup(label: string, items: Array<{ flatIndex: number, item: FlatPanelItem }>, activeIndex: number, clearable: boolean): HTMLDivElement {
    const group = document.createElement('div')
    group.className = 'search-suggestion-group'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', label)

    const header = document.createElement('div')
    header.className = 'search-suggestion-group-header'
    const title = document.createElement('span')
    title.textContent = label
    header.append(title)
    if (clearable) {
      const clearButton = document.createElement('button')
      clearButton.type = 'button'
      clearButton.className = 'search-suggestion-clear'
      clearButton.tabIndex = -1
      clearButton.dataset.action = 'clear'
      clearButton.textContent = '全部清除'
      header.append(clearButton)
    }
    group.append(header)

    for (const { flatIndex, item } of items) {
      const option = document.createElement('div')
      option.className = 'search-suggestion-item'
      option.id = `search-suggestion-option-${flatIndex}`
      option.setAttribute('role', 'option')
      option.setAttribute('aria-selected', String(flatIndex === activeIndex))
      option.dataset.action = 'select'
      option.dataset.index = String(flatIndex)

      const iconWrap = document.createElement('span')
      iconWrap.className = 'search-suggestion-kind-icon'
      iconWrap.setAttribute('aria-hidden', 'true')
      iconWrap.append(createSvgIcon(item.kind === 'history' ? '#i-history' : '#i-search'))

      const text = document.createElement('span')
      text.className = 'search-suggestion-text'
      text.textContent = item.query

      option.append(iconWrap, text)
      if (item.kind === 'history' && item.id) {
        const removeButton = document.createElement('button')
        removeButton.type = 'button'
        removeButton.className = 'search-suggestion-remove'
        removeButton.tabIndex = -1
        removeButton.dataset.action = 'remove'
        removeButton.dataset.id = item.id
        removeButton.setAttribute('aria-label', `删除最近搜索：${item.query}`)
        removeButton.title = '删除这条记录'
        removeButton.append(createSvgIcon('#i-close'))
        option.append(removeButton)
      }
      group.append(option)
    }
    return group
  }

  return {
    render(state: SuggestionPanelRenderState): number {
      const flat: FlatPanelItem[] = [
        ...state.history.map(entry => ({ kind: 'history' as const, id: entry.id, query: entry.query })),
        ...state.remote.map(query => ({ kind: 'remote' as const, query }))
      ]
      currentItems = flat

      if (!state.open || flat.length === 0) {
        listbox.replaceChildren()
        popup.hidden = true
        input.setAttribute('aria-expanded', 'false')
        input.removeAttribute('aria-activedescendant')
        return 0
      }

      const historyCount = state.history.length
      const remoteCount = state.remote.length
      const activeValid = state.activeIndex >= 0 && state.activeIndex < flat.length
      const activeId = activeValid ? `search-suggestion-option-${state.activeIndex}` : null

      listbox.replaceChildren()
      if (historyCount > 0) {
        listbox.append(buildGroup('最近搜索', flat.slice(0, historyCount).map((item, index) => ({ flatIndex: index, item })), state.activeIndex, true))
      }
      if (remoteCount > 0) {
        listbox.append(buildGroup('搜索建议', flat.slice(historyCount).map((item, offset) => ({ flatIndex: historyCount + offset, item })), state.activeIndex, false))
      }

      popup.hidden = false
      input.setAttribute('aria-expanded', 'true')
      if (activeId) {
        input.setAttribute('aria-activedescendant', activeId)
        const activeElement = listbox.querySelector<HTMLElement>(`#${activeId}`)
        if (activeElement && typeof activeElement.scrollIntoView === 'function') {
          activeElement.scrollIntoView({ block: 'nearest' })
        }
      } else {
        input.removeAttribute('aria-activedescendant')
      }
      return flat.length
    }
  }
}

export interface SearchSettingsControlHandlers {
  onHistoryEnabledChange: (enabled: boolean) => Promise<void>
  onSuggestionsEnabledChange: (enabled: boolean) => Promise<void>
  onClearHistory: () => Promise<void>
  notify: (message: string) => void
  sync: () => void
}

export function syncSearchSettingsControls(
  settings: { searchHistoryEnabled: boolean; searchSuggestionsEnabled: boolean },
  historyCount: number
): void {
  const historyToggle = document.querySelector<HTMLInputElement>('#search-history-enabled')
  const suggestionsToggle = document.querySelector<HTMLInputElement>('#search-suggestions-enabled')
  const clearButton = document.querySelector<HTMLButtonElement>('#clear-search-history')
  if (historyToggle) historyToggle.checked = settings.searchHistoryEnabled
  if (suggestionsToggle) suggestionsToggle.checked = settings.searchSuggestionsEnabled
  if (clearButton) clearButton.disabled = historyCount === 0
}

export function bindSearchSettingsControls(handlers: SearchSettingsControlHandlers): void {
  const historyToggle = document.querySelector<HTMLInputElement>('#search-history-enabled')
  const suggestionsToggle = document.querySelector<HTMLInputElement>('#search-suggestions-enabled')
  const clearButton = document.querySelector<HTMLButtonElement>('#clear-search-history')

  historyToggle?.addEventListener('change', () => {
    const enabled = historyToggle.checked
    void handlers.onHistoryEnabledChange(enabled)
      .catch(() => handlers.notify('最近搜索设置未能保存，请重试。'))
      .finally(() => handlers.sync())
  })

  suggestionsToggle?.addEventListener('change', () => {
    const enabled = suggestionsToggle.checked
    try {
      const task = handlers.onSuggestionsEnabledChange(enabled)
      void task.catch(() => handlers.notify('联网搜索建议设置未能保存，请重试。')).finally(() => handlers.sync())
    } catch {
      handlers.notify('联网搜索建议设置未能保存，请重试。')
      handlers.sync()
    }
  })

  clearButton?.addEventListener('click', () => {
    clearButton.disabled = true
    void handlers.onClearHistory()
      .catch(() => handlers.notify('最近搜索暂时无法清除，请重试。'))
      .finally(() => handlers.sync())
  })
}
