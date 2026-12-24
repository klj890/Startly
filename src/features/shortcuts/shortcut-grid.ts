import { MAX_SHORTCUTS, type Shortcut } from '../../types'

let managementMode = false

function svgIcon(symbol: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'icon')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#${symbol}`)
  svg.append(use)
  return svg
}

function fallbackLetter(title: string): string {
  return Array.from(title.trim())[0]?.toUpperCase() ?? 'S'
}

function createCard(shortcut: Shortcut): HTMLElement {
  const card = document.createElement('article')
  card.className = 'shortcut shortcut-card'
  card.dataset.id = shortcut.id
  card.draggable = managementMode

  const link = document.createElement('a')
  link.className = 'shortcut-link'
  link.href = shortcut.url
  link.setAttribute('aria-label', `打开 ${shortcut.title}`)

  const icon = document.createElement('span')
  icon.className = 'site-icon fallback-icon'
  icon.dataset.iconKey = shortcut.iconKey ?? ''
  icon.textContent = fallbackLetter(shortcut.title)

  const meta = document.createElement('span')
  meta.className = 'site-meta'
  const name = document.createElement('span')
  name.className = 'site-name'
  name.textContent = shortcut.title
  const url = document.createElement('span')
  url.className = 'site-url'
  url.textContent = new URL(shortcut.url).hostname
  meta.append(name, url)
  link.append(icon, meta)

  const edit = document.createElement('button')
  edit.className = 'more-button'
  edit.type = 'button'
  edit.dataset.action = 'edit'
  edit.setAttribute('aria-label', `编辑 ${shortcut.title}`)
  edit.append(svgIcon('i-more'))
  card.append(link, edit)
  return card
}

export function renderShortcuts(container: HTMLElement, shortcuts: Shortcut[]): void {
  const addButton = document.querySelector<HTMLButtonElement>('#add-button')
  const cards = shortcuts.map(createCard)
  if (addButton) {
    addButton.disabled = shortcuts.length >= MAX_SHORTCUTS
    container.replaceChildren(...cards, addButton)
  } else {
    container.replaceChildren(...cards)
  }
  const count = document.querySelector<HTMLElement>('#shortcut-count')
  if (count) count.textContent = `${shortcuts.length} 个网站`
  const limit = document.querySelector<HTMLElement>('#limit-note')
  if (limit) limit.hidden = shortcuts.length < MAX_SHORTCUTS
}

export function bindShortcutGrid(container: HTMLElement, onEdit: (id: string) => void): void {
  container.addEventListener('click', event => {
    const target = event.target as HTMLElement
    const edit = target.closest<HTMLButtonElement>('button[data-action="edit"]')
    if (!edit) return
    const card = edit.closest<HTMLElement>('[data-id]')
    if (card?.dataset.id) onEdit(card.dataset.id)
  })
}

export function setManagementMode(container: HTMLElement, enabled: boolean): void {
  managementMode = enabled
  for (const card of container.querySelectorAll<HTMLElement>('.shortcut-card')) card.draggable = enabled
  const button = document.querySelector<HTMLButtonElement>('#manage-button')
  if (button) button.setAttribute('aria-pressed', String(enabled))
  const hint = document.querySelector<HTMLElement>('#ordering-hint')
  if (hint) hint.hidden = !enabled
}

interface OrderingHandlers {
  getShortcuts: () => Shortcut[]
  onMove: (id: string, targetIndex: number) => Promise<void>
  notify: (message: string) => void
}

export function bindShortcutOrdering(container: HTMLElement, handlers: OrderingHandlers): void {
  let draggedId: string | null = null
  let moving = false

  function clearDragState(): void {
    draggedId = null
    for (const card of container.querySelectorAll('.shortcut-card')) card.classList.remove('dragging', 'drop-target')
  }

  container.addEventListener('dragstart', event => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('.shortcut-card')
    if (!managementMode || !card?.dataset.id) {
      event.preventDefault()
      return
    }
    draggedId = card.dataset.id
    card.classList.add('dragging')
    event.dataTransfer?.setData('text/plain', draggedId)
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  })
  container.addEventListener('dragover', event => {
    if (!managementMode || !draggedId) return
    event.preventDefault()
    const target = (event.target as HTMLElement).closest<HTMLElement>('.shortcut-card')
    for (const card of container.querySelectorAll<HTMLElement>('.shortcut-card')) {
      card.classList.toggle('drop-target', card === target && card.dataset.id !== draggedId)
    }
  })
  container.addEventListener('drop', event => {
    if (!draggedId || moving) return
    event.preventDefault()
    const id = draggedId
    const target = (event.target as HTMLElement).closest<HTMLElement>('.shortcut-card')
    const shortcuts = handlers.getShortcuts()
    const targetIndex = target?.dataset.id
      ? shortcuts.findIndex(item => item.id === target.dataset.id)
      : shortcuts.length - 1
    if (targetIndex < 0) {
      clearDragState()
      return
    }
    moving = true
    void handlers.onMove(id, targetIndex).catch(error => {
      handlers.notify(error instanceof Error ? error.message : '排序未保存，请重试。')
    }).finally(() => {
      moving = false
      clearDragState()
    })
  })
  container.addEventListener('dragend', clearDragState)
  container.addEventListener('dragleave', event => {
    if (!container.contains(event.relatedTarget as Node | null)) clearDragState()
  })
}
