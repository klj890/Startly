import type { SearchEngine } from '../../types'

const SUGGESTION_ORIGIN = 'https://suggestqueries.google.com/*'
const SUGGESTION_ENDPOINT = 'https://suggestqueries.google.com/complete/search'
const SUGGESTION_PERMISSION = { origins: [SUGGESTION_ORIGIN] }
const DEBOUNCE_MS = 300
const TIMEOUT_MS = 3_000
const FAILURE_COOLDOWN_MS = 60_000
const MAX_CACHE_ENTRIES = 20
const MAX_RESPONSE_BYTES = 64 * 1024
const MAX_SUGGESTIONS = 8
const MAX_SUGGESTION_LENGTH = 200

interface SearchSuggestionHandlers {
  getRequestedState: () => boolean
  getEngine: () => SearchEngine
  onRequestedStateChange: (enabled: boolean) => Promise<void>
  onAvailabilityChange: (available: boolean) => void
  notify: (message: string) => void
}

interface PendingRequest {
  resolve: (suggestions: string[]) => void
  timer: ReturnType<typeof setTimeout> | null
  controller: AbortController | null
}

function includesSuggestionOrigin(permissions: chrome.permissions.Permissions): boolean {
  return permissions.origins?.includes(SUGGESTION_ORIGIN) === true
}

async function readLimitedText(response: Response): Promise<string> {
  const contentLength = response.headers.get('content-length')
  if (contentLength !== null && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_RESPONSE_BYTES) {
    throw new Error('Suggestion response is too large')
  }

  if (!response.body) {
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_RESPONSE_BYTES) throw new Error('Suggestion response is too large')
    return new TextDecoder().decode(buffer)
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_RESPONSE_BYTES) {
        try {
          await reader.cancel()
        } catch {
        }
        throw new Error('Suggestion response is too large')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

function parseSuggestions(text: string): string[] {
  const payload: unknown = JSON.parse(text)
  if (!Array.isArray(payload) || !Array.isArray(payload[1]) || payload[1].length > MAX_SUGGESTIONS) {
    throw new Error('Invalid suggestion response')
  }
  const suggestions = payload[1].map(value => {
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_SUGGESTION_LENGTH) {
      throw new Error('Invalid suggestion entry')
    }
    return value
  })
  return suggestions
}

export class SearchSuggestionService {
  private readonly incognito = chrome.extension?.inIncognitoContext === true
  private permissionGranted = false
  private availability: boolean | null = null
  private listening = false
  private generation = 0
  private stateVersion = 0
  private stateTransaction: Promise<void> = Promise.resolve()
  private permissionVersion = 0
  private pending: PendingRequest | null = null
  private cooldownUntil = 0
  private readonly cache = new Map<string, string[]>()

  constructor(private readonly handlers: SearchSuggestionHandlers) {}

  async initialize(): Promise<void> {
    if (!this.listening) {
      this.listening = true
      chrome.permissions.onAdded.addListener(this.handlePermissionAdded)
      chrome.permissions.onRemoved.addListener(this.handlePermissionRemoved)
    }
    if (this.incognito) {
      this.syncAvailability()
      return
    }

    const permissionVersion = this.permissionVersion
    try {
      const granted = await chrome.permissions.contains(SUGGESTION_PERMISSION)
      if (permissionVersion === this.permissionVersion) this.setPermission(granted)
      if (!this.permissionGranted && this.handlers.getRequestedState()) {
        await this.saveRequestedState(false, '搜索预测权限已撤销，设置未能同步，请重试。')
      } else if (this.permissionGranted && !this.handlers.getRequestedState()) {
        await this.removePermission()
      }
    } catch {
      if (permissionVersion === this.permissionVersion) this.setPermission(false)
      this.cancel()
      if (this.handlers.getRequestedState()) {
        await this.saveRequestedState(false, '搜索预测权限暂时无法验证，设置已保持关闭。')
      }
    }
    this.syncAvailability()
  }

  async setEnabled(enabled: boolean): Promise<void> {
    if (enabled && !this.incognito) {
      const permissionRequest = chrome.permissions.request(SUGGESTION_PERMISSION)
      const stateVersion = ++this.stateVersion
      await this.enqueueStateTransaction(() => this.finishEnable(permissionRequest, stateVersion))
      return
    }

    const stateVersion = ++this.stateVersion
    await this.enqueueStateTransaction(() => this.finishSetEnabled(enabled, stateVersion))
  }

  private async finishSetEnabled(enabled: boolean, stateVersion: number): Promise<void> {
    this.cancel()
    this.cache.clear()
    if (!enabled) this.setPermission(false)
    this.syncAvailability()

    if (enabled) {
      await this.saveRequestedState(false, '无痕模式下无法开启搜索预测。')
      this.handlers.notify('无痕模式下无法使用搜索预测。')
      return
    }

    await this.saveRequestedState(false, '搜索预测设置未能保存，请重试。')
    if (stateVersion === this.stateVersion) await this.removePermission()
  }

  private enqueueStateTransaction(operation: () => Promise<void>): Promise<void> {
    const previous = this.stateTransaction
    const transaction = (async () => {
      await previous
      await operation()
    })()
    this.stateTransaction = transaction
    return transaction
  }

  isAvailable(): boolean {
    this.syncAvailability()
    return this.availability === true
  }

  async getSuggestions(rawQuery: string): Promise<string[]> {
    this.cancel()
    const query = rawQuery.trim()
    if (!query || !this.isAvailable() || Date.now() < this.cooldownUntil) return []

    const cached = this.cache.get(query)
    if (cached) {
      this.cache.delete(query)
      this.cache.set(query, cached)
      return [...cached]
    }

    const generation = this.generation
    return new Promise(resolve => {
      const pending: PendingRequest = { resolve, timer: null, controller: null }
      pending.timer = setTimeout(() => {
        void this.fetchForRequest(query, generation, pending)
      }, DEBOUNCE_MS)
      this.pending = pending
    })
  }

  cancel(): void {
    this.generation++
    const pending = this.pending
    this.pending = null
    if (!pending) return
    if (pending.timer !== null) clearTimeout(pending.timer)
    pending.controller?.abort()
    pending.resolve([])
  }

  private async finishEnable(permissionRequest: Promise<boolean>, stateVersion: number): Promise<void> {
    let granted = false
    try {
      granted = await permissionRequest
    } catch {
      granted = false
    }

    if (stateVersion !== this.stateVersion) return
    if (!granted) {
      this.cancel()
      this.cache.clear()
      this.setPermission(false)
      await this.removePermission()
      await this.saveRequestedState(false, '搜索预测未获授权，设置未能同步，请重试。')
      this.handlers.notify('未获得搜索预测权限，设置保持关闭。')
      return
    }

    this.setPermission(true)
    try {
      await this.handlers.onRequestedStateChange(true)
    } catch {
      if (stateVersion !== this.stateVersion) return
      this.cancel()
      this.cache.clear()
      this.setPermission(false)
      await this.removePermission()
      await this.saveRequestedState(false, '搜索预测设置状态未能回滚，请重试。')
      this.handlers.notify('搜索预测设置未能保存，请重试。')
      return
    }

    if (stateVersion !== this.stateVersion) return
    this.syncAvailability()
  }

  private async fetchForRequest(query: string, generation: number, pending: PendingRequest): Promise<void> {
    pending.timer = null
    if (!this.isCurrent(generation, pending) || !this.isAvailable() || Date.now() < this.cooldownUntil) {
      this.finishRequest(generation, pending, [])
      return
    }

    const controller = new AbortController()
    pending.controller = controller
    try {
      const suggestions = await this.fetchSuggestions(query, controller.signal)
      if (!this.isCurrent(generation, pending) || controller.signal.aborted) return
      this.storeCached(query, suggestions)
      this.finishRequest(generation, pending, suggestions)
    } catch {
      const shouldCooldown = this.isCurrent(generation, pending) && !controller.signal.aborted
      controller.abort()
      if (!shouldCooldown) return
      this.cooldownUntil = Date.now() + FAILURE_COOLDOWN_MS
      this.finishRequest(generation, pending, [])
    }
  }

  private async fetchSuggestions(query: string, signal: AbortSignal): Promise<string[]> {
    const url = new URL(SUGGESTION_ENDPOINT)
    url.searchParams.set('client', 'chrome')
    url.searchParams.set('q', query)
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: requestSignal
    })
    if (!response.ok) throw new Error('Suggestion request failed')
    return parseSuggestions(await readLimitedText(response))
  }

  private isCurrent(generation: number, pending: PendingRequest): boolean {
    return this.generation === generation && this.pending === pending
  }

  private finishRequest(generation: number, pending: PendingRequest, suggestions: string[]): void {
    if (!this.isCurrent(generation, pending)) return
    this.pending = null
    pending.resolve([...suggestions])
  }

  private storeCached(query: string, suggestions: string[]): void {
    this.cache.delete(query)
    this.cache.set(query, [...suggestions])
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value
      if (typeof oldest !== 'string') break
      this.cache.delete(oldest)
    }
  }

  private syncAvailability(): void {
    const available = !this.incognito && this.permissionGranted && this.handlers.getRequestedState() &&
      this.handlers.getEngine() === 'google'
    if (this.availability === available) return
    this.availability = available
    this.handlers.onAvailabilityChange(available)
  }

  private setPermission(granted: boolean): void {
    if (this.permissionGranted !== granted) this.permissionVersion++
    this.permissionGranted = granted
    this.syncAvailability()
  }

  private async saveRequestedState(enabled: boolean, errorMessage: string): Promise<void> {
    try {
      await this.handlers.onRequestedStateChange(enabled)
    } catch {
      this.handlers.notify(errorMessage)
    }
  }

  private async removePermission(): Promise<void> {
    try {
      await chrome.permissions.remove(SUGGESTION_PERMISSION)
    } catch {
      this.handlers.notify('搜索预测授权未能撤销，请在扩展权限设置中检查。')
    }
    this.setPermission(false)
  }

  private readonly handlePermissionAdded = (permissions: chrome.permissions.Permissions): void => {
    if (!includesSuggestionOrigin(permissions)) return
    this.permissionVersion++
    this.setPermission(true)
  }

  private readonly handlePermissionRemoved = (permissions: chrome.permissions.Permissions): void => {
    if (!includesSuggestionOrigin(permissions)) return
    this.stateVersion++
    this.permissionVersion++
    this.cancel()
    this.cache.clear()
    this.setPermission(false)
    void this.enqueueStateTransaction(async () => {
      if (!this.permissionGranted && this.handlers.getRequestedState()) {
        await this.saveRequestedState(false, '搜索预测权限已撤销，设置未能同步，请重试。')
      }
    })
  }
}
