import type { SearchHistoryEntry } from '../../types'

const HISTORY_KEY = 'startly.search-history'
const MAX_HISTORY = 10
const LOCK_NAME = 'startly:search-history'

function validQuery(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 500
}

function parseEntries(value: unknown): SearchHistoryEntry[] {
  if (!Array.isArray(value)) return []
  return value.filter(entry => {
    if (typeof entry !== 'object' || entry === null) return false
    const candidate = entry as Record<string, unknown>
    return typeof candidate.id === 'string' && candidate.id.length > 0 && candidate.id.length <= 100 &&
      validQuery(candidate.query) && typeof candidate.lastUsedAt === 'number' &&
      Number.isFinite(candidate.lastUsedAt) && candidate.lastUsedAt >= 0
  }).map(entry => ({
    id: entry.id,
    query: entry.query.trim(),
    lastUsedAt: entry.lastUsedAt
  })).sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, MAX_HISTORY)
}

function getStored(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(HISTORY_KEY, result => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(result[HISTORY_KEY])
    })
  })
}

function setStored(entries: SearchHistoryEntry[]): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [HISTORY_KEY]: entries }, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    })
  })
}

function removeStored(): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.remove(HISTORY_KEY, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    })
  })
}

function withLock(task: () => Promise<void>): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request<void>(LOCK_NAME, async () => { await task() })
  }
  return task()
}

export class SearchHistoryStore {
  private entries: SearchHistoryEntry[] = []
  private listening = false
  private readonly incognito = chrome.extension?.inIncognitoContext === true

  constructor(
    private readonly onChange: (entries: SearchHistoryEntry[]) => void = () => {},
    private readonly onError: (message: string) => void = () => {}
  ) {}

  async initialize(): Promise<void> {
    if (!this.incognito) {
      if (!this.listening) {
        this.listening = true
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'local' || !changes[HISTORY_KEY]) return
          this.entries = parseEntries(changes[HISTORY_KEY].newValue)
          this.emit()
        })
      }
      try {
        this.entries = parseEntries(await getStored())
      } catch {
        this.onError('最近搜索暂时无法读取，本次将只保留在页面中。')
      }
    }
    this.emit()
  }

  getEntries(): SearchHistoryEntry[] {
    return this.entries.map(entry => ({ ...entry }))
  }

  async record(rawQuery: string): Promise<void> {
    const query = rawQuery.trim()
    if (!validQuery(query)) return
    await withLock(async () => {
      const current = await this.readCurrent()
      const now = Date.now()
      const next = [
        { id: crypto.randomUUID(), query, lastUsedAt: now },
        ...current.filter(entry => entry.query !== query)
      ].slice(0, MAX_HISTORY)
      await this.persist(next)
    })
  }

  async remove(id: string): Promise<void> {
    if (!id) return
    await withLock(async () => {
      const current = await this.readCurrent()
      await this.persist(current.filter(entry => entry.id !== id))
    })
  }

  async clear(): Promise<void> {
    await withLock(async () => {
      this.entries = []
      if (!this.incognito) {
        try {
          await removeStored()
        } catch {
          this.onError('最近搜索暂时无法清除，本次仅在页面中清除。')
        }
      }
      this.emit()
    })
  }

  private async readCurrent(): Promise<SearchHistoryEntry[]> {
    if (this.incognito) return this.entries
    try {
      return parseEntries(await getStored())
    } catch {
      return this.entries
    }
  }

  private async persist(entries: SearchHistoryEntry[]): Promise<void> {
    this.entries = entries
    if (!this.incognito) {
      try {
        await setStored(entries)
      } catch {
        this.onError('最近搜索暂时无法保存，本次将只保留在页面中。')
      }
    }
    this.emit()
  }

  private emit(): void {
    this.onChange(this.getEntries())
  }
}
