import type { ThemeMode } from '../../types'

const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme-choice]'))

export function syncThemeControls(mode: ThemeMode): void {
  for (const button of buttons) {
    const selected = button.dataset.themeChoice === mode
    button.classList.toggle('active', selected)
    button.setAttribute('aria-pressed', String(selected))
  }
}

export function bindThemeControls(onChange: (mode: ThemeMode) => Promise<void>): void {
  let changing = false
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const mode = button.dataset.themeChoice as ThemeMode
      if (changing) return
      changing = true
      for (const item of buttons) item.disabled = true
      try {
        await onChange(mode)
      } finally {
        changing = false
        for (const item of buttons) item.disabled = false
      }
    })
  }
}
