import type { Shortcut } from '../../types'
import { normalizeHttpUrl, normalizeTitle } from '../../shared/validation'
import type { ShortcutInput } from './shortcut-model'

interface ShortcutDialogHandlers {
  onSave: (id: string | null, input: ShortcutInput) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onMove: (id: string, targetIndex: number) => Promise<void>
  getShortcuts: () => Shortcut[]
  notify: (message: string) => void
}

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`缺少界面元素：${selector}`)
  return element
}

const dialog = required<HTMLDialogElement>('#shortcut-dialog')
const form = required<HTMLFormElement>('#shortcut-form')
const nameInput = required<HTMLInputElement>('#site-name')
const urlInput = required<HTMLInputElement>('#site-url')
const nameError = required<HTMLElement>('#name-error')
const urlError = required<HTMLElement>('#url-error')
const saveButton = required<HTMLButtonElement>('#save-shortcut')
const deleteButton = required<HTMLButtonElement>('#delete-shortcut')
const moveBackButton = required<HTMLButtonElement>('#move-back')
const moveForwardButton = required<HTMLButtonElement>('#move-forward')
const confirmDialog = required<HTMLDialogElement>('#confirm-dialog')
const confirmDeleteButton = required<HTMLButtonElement>('#confirm-delete')
let editingId: string | null = null
let saving = false
let sessionVersion = 0

function setPreviewLetter(title: string): void {
  const preview = required<HTMLElement>('#icon-preview')
  preview.replaceChildren()
  preview.textContent = Array.from(title.trim())[0]?.toUpperCase() ?? 'S'
}

export function updateDialogIcon(url: string | null, title: string): void {
  const preview = required<HTMLElement>('#icon-preview')
  preview.replaceChildren()
  if (!url) {
    setPreviewLetter(title)
    return
  }
  const image = document.createElement('img')
  image.alt = ''
  image.src = url
  image.addEventListener('error', () => setPreviewLetter(title), { once: true })
  preview.append(image)
}

export function setIconStatus(message: string): void {
  required<HTMLElement>('#icon-status').textContent = message
}

export function getOpenShortcutId(): string | null {
  return dialog.open ? editingId : null
}

function syncMoveButtons(): void {
  if (!editingId) return
  const shortcuts = handlers.getShortcuts()
  const index = shortcuts.findIndex(item => item.id === editingId)
  moveBackButton.disabled = index <= 0
  moveForwardButton.disabled = index < 0 || index >= shortcuts.length - 1
}

export function openShortcutDialog(shortcut: Shortcut | null): void {
  sessionVersion += 1
  saving = false
  saveButton.disabled = false
  editingId = shortcut?.id ?? null
  required<HTMLElement>('#shortcut-dialog-title').textContent = shortcut ? '编辑快捷方式' : '添加快捷方式'
  nameInput.value = shortcut?.title ?? ''
  urlInput.value = shortcut?.url ?? ''
  nameError.textContent = ''
  urlError.textContent = ''
  deleteButton.hidden = !shortcut
  moveBackButton.hidden = !shortcut
  moveForwardButton.hidden = !shortcut
  setPreviewLetter(shortcut?.title ?? 'S')
  setIconStatus(shortcut?.iconKey ? '已保存到本地，可随时重新获取。' : '输入网址后可自动获取，也可以手动上传。')
  required<HTMLButtonElement>('#upload-icon').disabled = true
  required<HTMLButtonElement>('#refresh-icon').disabled = true
  syncMoveButtons()
  dialog.showModal()
}

let handlers: ShortcutDialogHandlers

export function bindShortcutDialog(bindings: ShortcutDialogHandlers): void {
  handlers = bindings
  required<HTMLButtonElement>('#add-button').addEventListener('click', () => openShortcutDialog(null))
  required<HTMLButtonElement>('#close-shortcut').addEventListener('click', () => dialog.close())
  required<HTMLButtonElement>('#cancel-shortcut').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => {
    sessionVersion += 1
    saving = false
    saveButton.disabled = false
    confirmDeleteButton.disabled = false
  })
  nameInput.addEventListener('input', () => { nameError.textContent = '' })
  urlInput.addEventListener('input', () => { urlError.textContent = '' })

  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (saving) return
    let title = ''
    let url = ''
    let valid = true
    try {
      title = normalizeTitle(nameInput.value)
    } catch (error) {
      nameError.textContent = error instanceof Error ? error.message : '网站名称无效'
      valid = false
    }
    try {
      url = normalizeHttpUrl(urlInput.value)
    } catch (error) {
      urlError.textContent = error instanceof Error ? error.message : '网站地址无效'
      valid = false
    }
    if (!valid) return
    const operationSession = sessionVersion
    const operationId = editingId
    saving = true
    saveButton.disabled = true
    try {
      await handlers.onSave(operationId, { title, url })
      if (operationSession === sessionVersion && dialog.open) dialog.close()
    } catch (error) {
      handlers.notify(error instanceof Error ? error.message : '保存失败，请重试。')
    } finally {
      if (operationSession === sessionVersion) {
        saving = false
        saveButton.disabled = false
      }
    }
  })

  deleteButton.addEventListener('click', () => {
    if (editingId) confirmDialog.showModal()
  })
  required<HTMLButtonElement>('#keep-shortcut').addEventListener('click', () => confirmDialog.close())
  confirmDeleteButton.addEventListener('click', async () => {
    if (!editingId || saving) return
    const operationSession = sessionVersion
    const operationId = editingId
    saving = true
    confirmDeleteButton.disabled = true
    try {
      await handlers.onDelete(operationId)
      if (operationSession === sessionVersion) {
        confirmDialog.close()
        if (dialog.open) dialog.close()
      }
    } catch (error) {
      handlers.notify(error instanceof Error ? error.message : '删除失败，请重试。')
    } finally {
      if (operationSession === sessionVersion) {
        saving = false
        confirmDeleteButton.disabled = false
      }
    }
  })

  async function move(delta: number): Promise<void> {
    if (!editingId || saving) return
    const shortcuts = handlers.getShortcuts()
    const index = shortcuts.findIndex(item => item.id === editingId)
    if (index < 0) return
    const operationSession = sessionVersion
    const operationId = editingId
    saving = true
    try {
      await handlers.onMove(operationId, index + delta)
      if (operationSession === sessionVersion) syncMoveButtons()
    } catch (error) {
      handlers.notify(error instanceof Error ? error.message : '排序未保存，请重试。')
    } finally {
      if (operationSession === sessionVersion) saving = false
    }
  }
  moveBackButton.addEventListener('click', () => move(-1))
  moveForwardButton.addEventListener('click', () => move(1))
}
