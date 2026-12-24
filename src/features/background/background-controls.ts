import type { BackgroundFit, ResolvedTheme, Settings } from '../../types'

const presetInputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="background"]'))
const fitButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-fit]'))
const overlayInput = document.querySelector<HTMLInputElement>('#overlay-range')
const overlayOutput = document.querySelector<HTMLOutputElement>('#range-value')

export function syncBackgroundControls(settings: Settings, theme: ResolvedTheme): void {
  for (const input of presetInputs) input.checked = settings.background.type === 'preset' && input.value === settings.background.presetId
  for (const button of fitButtons) {
    const selected = button.dataset.fit === settings.background.fit
    button.classList.toggle('active', selected)
    button.setAttribute('aria-pressed', String(selected))
  }
  if (overlayInput) overlayInput.value = String(settings.background.overlay ?? (theme === 'dark' ? 24 : 12))
  if (overlayOutput) overlayOutput.value = settings.background.overlay === null ? '自动' : `${settings.background.overlay}%`
}

interface BackgroundControlHandlers {
  getSettings: () => Settings
  onPreview: (settings: Settings) => Promise<void>
  onPreset: (presetId: string) => Promise<void>
  onUpload: (file: File) => Promise<void>
  onDisplay: (fit?: BackgroundFit, overlay?: number) => Promise<void>
  onReset: () => Promise<void>
  notify: (message: string) => void
}

export function bindBackgroundControls(handlers: BackgroundControlHandlers): void {
  const fileInput = document.querySelector<HTMLInputElement>('#background-file')
  const upload = document.querySelector<HTMLButtonElement>('#upload-background')
  const reset = document.querySelector<HTMLButtonElement>('#reset-settings')
  if (!fileInput || !upload || !reset || !overlayInput) return
  const fileField = fileInput
  const uploadButton = upload
  const resetButton = reset
  const overlayField = overlayInput
  const controls: Array<HTMLButtonElement | HTMLInputElement> = [...presetInputs, ...fitButtons, uploadButton, resetButton, overlayField]
  let changing = false

  async function run(operation: () => Promise<void>): Promise<void> {
    if (changing) return
    changing = true
    for (const control of controls) control.disabled = true
    try {
      await operation()
    } catch (error) {
      try {
        await handlers.onPreview(handlers.getSettings())
      } catch (rollbackError) {
        console.error('背景预览恢复失败', rollbackError)
      }
      handlers.notify(error instanceof Error ? error.message : '背景设置未保存，请重试。')
    } finally {
      changing = false
      for (const control of controls) control.disabled = false
    }
  }

  for (const input of presetInputs) {
    input.addEventListener('change', () => run(async () => {
      const preview = structuredClone(handlers.getSettings())
      preview.background.type = 'preset'
      preview.background.presetId = input.value
      preview.background.imageKey = null
      await handlers.onPreview(preview)
      await handlers.onPreset(input.value)
    }))
  }
  for (const button of fitButtons) {
    button.addEventListener('click', () => run(async () => {
      const fit = button.dataset.fit as BackgroundFit
      const preview = structuredClone(handlers.getSettings())
      preview.background.fit = fit
      await handlers.onPreview(preview)
      await handlers.onDisplay(fit)
    }))
  }
  overlayField.addEventListener('change', () => run(async () => {
    const overlay = Number(overlayField.value)
    const preview = structuredClone(handlers.getSettings())
    preview.background.overlay = overlay
    await handlers.onPreview(preview)
    await handlers.onDisplay(undefined, overlay)
  }))
  uploadButton.addEventListener('click', () => fileField.click())
  fileField.addEventListener('change', () => {
    const file = fileField.files?.[0]
    if (file) void run(() => handlers.onUpload(file)).finally(() => { fileField.value = '' })
  })
  resetButton.addEventListener('click', () => run(handlers.onReset))
}
