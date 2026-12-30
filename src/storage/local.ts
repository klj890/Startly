import { defaultSettings, type Settings, type Shortcut } from '../types'
import { parseSettings, parseShortcuts } from '../shared/validation'

export const SHORTCUTS_KEY = 'startly.shortcuts'
export const SETTINGS_KEY = 'startly.settings'

function getLocal(keys: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, result => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(result)
    })
  })
}

function setLocal(values: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(values, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    })
  })
}

export async function loadShortcuts(): Promise<Shortcut[]> {
  const stored = await getLocal([SHORTCUTS_KEY])
  return parseShortcuts(stored[SHORTCUTS_KEY])
}

export async function loadSettings(): Promise<Settings> {
  const stored = await getLocal([SETTINGS_KEY])
  return parseSettings(stored[SETTINGS_KEY])
}

export async function loadAppData(): Promise<{ shortcuts: Shortcut[]; settings: Settings }> {
  const stored = await getLocal([SHORTCUTS_KEY, SETTINGS_KEY])
  const initial: Record<string, unknown> = {}
  if (stored[SHORTCUTS_KEY] === undefined) initial[SHORTCUTS_KEY] = []
  if (stored[SETTINGS_KEY] === undefined) initial[SETTINGS_KEY] = defaultSettings()
  if (Object.keys(initial).length > 0) await setLocal(initial)
  return {
    shortcuts: parseShortcuts(stored[SHORTCUTS_KEY]),
    settings: parseSettings(stored[SETTINGS_KEY])
  }
}

export async function saveShortcuts(shortcuts: Shortcut[]): Promise<void> {
  await setLocal({ [SHORTCUTS_KEY]: structuredClone(shortcuts) })
}

export async function saveSettings(settings: Settings): Promise<void> {
  await setLocal({ [SETTINGS_KEY]: structuredClone(settings) })
}
