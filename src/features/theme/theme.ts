import type { ResolvedTheme, ThemeMode } from '../../types'

const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'system' ? (darkMedia.matches ? 'dark' : 'light') : mode
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode)
  document.documentElement.dataset.theme = resolved
  document.documentElement.style.colorScheme = resolved
  return resolved
}

export function watchSystemTheme(getMode: () => ThemeMode): () => void {
  const listener = (): void => {
    if (getMode() !== 'system') return
    const resolved = applyTheme('system')
    window.dispatchEvent(new CustomEvent<ResolvedTheme>('startly:theme-change', { detail: resolved }))
  }
  darkMedia.addEventListener('change', listener)
  return () => darkMedia.removeEventListener('change', listener)
}
