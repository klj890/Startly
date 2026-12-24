import type { SearchEngine } from '../../types'

const SEARCH_ENGINES: Record<SearchEngine, { action: string; parameter: string }> = {
  google: { action: 'https://www.google.com/search', parameter: 'q' },
  bing: { action: 'https://www.bing.com/search', parameter: 'q' },
  baidu: { action: 'https://www.baidu.com/s', parameter: 'wd' }
}

interface SearchHandlers {
  getEngine: () => SearchEngine
  onEngineChange: (engine: SearchEngine) => Promise<void>
  notify: (message: string) => void
}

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
}

export function initializeSearch(handlers: SearchHandlers): void {
  const form = document.querySelector<HTMLFormElement>('#web-search-form')
  const input = document.querySelector<HTMLInputElement>('#search-query')
  const select = document.querySelector<HTMLSelectElement>('#search-engine')
  const submit = document.querySelector<HTMLButtonElement>('#search-submit')
  if (!form || !input || !select || !submit) return
  let newTabRequested = false
  let savingEngine = false

  input.addEventListener('input', () => input.setCustomValidity(''))
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || (!event.metaKey && !event.ctrlKey)) return
    event.preventDefault()
    if (event.isComposing || event.keyCode === 229 || savingEngine) return
    newTabRequested = true
    form.requestSubmit()
    newTabRequested = false
  })

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (savingEngine) return
    let url: string
    try {
      url = buildSearchUrl(handlers.getEngine(), input.value)
    } catch (error) {
      const message = error instanceof Error ? error.message : '请输入搜索内容'
      input.setCustomValidity(message)
      input.reportValidity()
      return
    }
    const openInNewTab = newTabRequested
    newTabRequested = false
    if (!openInNewTab) {
      window.location.assign(url)
      return
    }
    submit.disabled = true
    void chrome.tabs.create({ url }).catch(error => {
      console.error('搜索标签页打开失败', error)
      handlers.notify('无法在新标签页搜索，请重试。')
    }).finally(() => {
      submit.disabled = false
    })
  })

  select.addEventListener('change', async () => {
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
    }
  })
}
