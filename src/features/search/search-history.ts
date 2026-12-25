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

function sameEntries(a: SearchHistoryEntry[], b: SearchHistoryEntry[]): boolean {
  return a.length === b.length && a.every((entry, index) => {
    const other = b[index]
    return entry.id === other.id && entry.query === other.query && entry.lastUsedAt === other.lastUsedAt
  })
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

function withLock(task: () => Promise<void>): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request<void>(LOCK_NAME, async () => { await task() })
  }
  return task()
}

export class SearchHistoryStore {
  private entries: SearchHistoryEntry[] = []
  private dirty = false
  private version = 0
  private initRun = 0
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
          this.version++
          if (this.dirty) return
          const incoming = parseEntries(changes[HISTORY_KEY].newValue)
          if (!sameEntries(this.entries, incoming)) {
            this.entries = incoming
            this.emit()
          }
        })
      }
      const run = ++this.initRun
      const versionAtStart = this.version
      try {
        const stored = parseEntries(await getStored())
        if (run === this.initRun && versionAtStart === this.version && !this.dirty) {
          this.entries = stored
        }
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
      await this.persist([], '最近搜索暂时无法清除，本次仅在页面中清除。')
    })
  }

  private async readCurrent(): Promise<SearchHistoryEntry[]> {
    if (this.incognito || this.dirty) return this.entries
    const versionAtStart = this.version
    try {
      const stored = parseEntries(await getStored())
      if (this.version !== versionAtStart || this.dirty) return this.entries
      return stored
    } catch {
      return this.entries
    }
  }

  private async persist(
    entries: SearchHistoryEntry[],
    errorMessage = '最近搜索暂时无法保存，本次将只保留在页面中。'
  ): Promise<void> {
    this.entries = entries
    this.version++
    if (this.incognito) {
      this.emit()
      return
    }
    try {
      await setStored(entries)
      this.dirty = false
    } catch {
      this.dirty = true
      this.onError(errorMessage)
    }
    this.emit()
  }

  private emit(): void {
    this.onChange(this.getEntries())
  }
}
