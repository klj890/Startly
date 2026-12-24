import { normalizeHttpUrl } from '../../shared/validation'
import { faviconUrl } from '../shortcuts/shortcut-icons'

interface BookmarkNode {
  id: string
  title: string
  url?: string
  children?: BookmarkNode[]
  folderType?: string
}

const popover = document.querySelector<HTMLElement>('#bookmarks-popover')
const list = document.querySelector<HTMLUListElement>('#bookmark-list')
const status = document.querySelector<HTMLElement>('#bookmark-status')
const search = document.querySelector<HTMLInputElement>('#bookmark-search')
const title = document.querySelector<HTMLElement>('#bookmarks-title')
const back = document.querySelector<HTMLButtonElement>('#bookmark-back')
let rootNodes: BookmarkNode[] = []
let parentById = new Map<string, string | null>()
let currentFolderId: string | null = null
let currentFolderTitle = '书签栏'
let renderVersion = 0
let refreshVersion = 0
let searchTimer = 0

function showStatus(message: string): void {
  if (!status) return
  status.textContent = message
  status.hidden = false
}

function iconElement(symbol: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'icon')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#${symbol}`)
  svg.append(use)
  return svg
}

function fallbackLetter(node: BookmarkNode): string {
  return Array.from((node.title || '书签').trim())[0]?.toUpperCase() ?? 'B'
}

function appendText(parent: HTMLElement, className: string, value: string): void {
  const element = document.createElement('span')
  element.className = className
  element.textContent = value
  parent.append(element)
}

function createBookmarkLink(node: BookmarkNode): HTMLLIElement | null {
  if (!node.url) return null
  let url: string
  try {
    url = normalizeHttpUrl(node.url)
  } catch {
    return null
  }
  const item = document.createElement('li')
  item.className = 'bookmark-item'
  const link = document.createElement('a')
  link.className = 'bookmark-link'
  link.href = url
  link.setAttribute('aria-label', `打开 ${node.title || '未命名书签'}`)
  const icon = document.createElement('span')
  icon.className = 'bookmark-icon'
  const image = document.createElement('img')
  image.alt = ''
  image.src = faviconUrl(url)
  image.addEventListener('error', () => {
    image.remove()
    icon.textContent = fallbackLetter(node)
  }, { once: true })
  icon.append(image)
  const meta = document.createElement('span')
  meta.className = 'bookmark-meta'
  appendText(meta, 'bookmark-title', node.title || '未命名书签')
  appendText(meta, 'bookmark-url', new URL(url).hostname)
  link.append(icon, meta)
  item.append(link)
  return item
}

function createFolder(node: BookmarkNode): HTMLLIElement {
  const source = findFolder(rootNodes, node.id) ?? node
  const item = document.createElement('li')
  item.className = 'bookmark-item'
  const button = document.createElement('button')
  button.className = 'bookmark-folder'
  button.type = 'button'
  button.addEventListener('click', () => {
    currentFolderId = node.id
    currentFolderTitle = node.title || '未命名文件夹'
    if (search) search.value = ''
    void renderCurrent()
  })
  const icon = document.createElement('span')
  icon.className = 'bookmark-icon'
  icon.append(iconElement('i-folder'))
  const meta = document.createElement('span')
  meta.className = 'bookmark-meta'
  appendText(meta, 'bookmark-title', node.title || '未命名文件夹')
  appendText(meta, 'bookmark-url', `${source.children?.length ?? 0} 项内容`)
  button.append(icon, meta)
  item.append(button)
  return item
}

function findFolder(nodes: BookmarkNode[], id: string): BookmarkNode | null {
  for (const node of nodes) {
    if (node.id === id) return node
    const nested = findFolder(node.children ?? [], id)
    if (nested) return nested
  }
  return null
}

function collectIds(nodes: BookmarkNode[], ids: Set<string>): void {
  for (const node of nodes) {
    ids.add(node.id)
    collectIds(node.children ?? [], ids)
  }
}

function renderNodes(nodes: BookmarkNode[]): void {
  if (!list || !status) return
  const items: HTMLLIElement[] = []
  for (const node of nodes) {
    const item = node.url ? createBookmarkLink(node) : createFolder(node)
    if (item) items.push(item)
  }
  list.replaceChildren(...items)
  status.hidden = items.length > 0
  if (items.length === 0) {
    showStatus(search?.value.trim() ? '没有找到匹配的书签。' : '这个目录还没有书签。')
  }
}

async function renderCurrent(): Promise<void> {
  const version = ++renderVersion
  const query = search?.value.trim() ?? ''
  let nodes = currentFolderId ? findFolder(rootNodes, currentFolderId)?.children ?? [] : rootNodes
  if (query) {
    const allowed = new Set<string>()
    collectIds(rootNodes, allowed)
    try {
      const results = await chrome.bookmarks.search({ query })
      nodes = results.filter(node => allowed.has(node.id)) as BookmarkNode[]
    } catch (error) {
      if (version !== renderVersion) return
      console.error('书签搜索失败', error)
      if (list) list.replaceChildren()
      showStatus('书签搜索失败，请重试。')
      return
    }
  }
  if (version !== renderVersion) return
  if (title) title.textContent = query ? `搜索：${query}` : currentFolderTitle
  if (back) back.hidden = !currentFolderId || Boolean(query)
  renderNodes(nodes)
}

async function refreshBookmarks(): Promise<void> {
  if (!popover || !status) return
  const version = ++refreshVersion
  renderVersion += 1
  showStatus('正在读取书签…')
  try {
    const tree = await chrome.bookmarks.getTree() as BookmarkNode[]
    if (version !== refreshVersion) return
    const roots = tree[0]?.children ?? []
    const root = roots.find(node => node.folderType === 'bookmarks-bar') ?? roots[0]
    if (!root) throw new Error('未找到 Chrome 书签栏')
    rootNodes = root.children ?? []
    parentById = new Map()
    function indexParents(nodes: BookmarkNode[], parent: string | null): void {
      for (const node of nodes) {
        parentById.set(node.id, parent)
        indexParents(node.children ?? [], node.id)
      }
    }
    indexParents(rootNodes, null)
    const currentFolder = currentFolderId ? findFolder(rootNodes, currentFolderId) : null
    if (currentFolderId && !currentFolder) {
      currentFolderId = null
      currentFolderTitle = '书签栏'
    } else if (currentFolder) {
      currentFolderTitle = currentFolder.title || '未命名文件夹'
    }
    await renderCurrent()
  } catch (error) {
    if (version !== refreshVersion) return
    console.error('书签读取失败', error)
    if (list) list.replaceChildren()
    showStatus('无法读取书签，请确认扩展已启用书签权限后重试。')
  }
}

export function initializeBookmarks(): void {
  if (!popover || !search || !back) return
  if (!chrome.bookmarks) {
    search.disabled = true
    showStatus('书签权限不可用，请重新加载扩展后再试。')
    return
  }
  popover.addEventListener('toggle', event => {
    if ((event as ToggleEvent).newState === 'open') void refreshBookmarks()
  })
  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer)
    searchTimer = window.setTimeout(() => void renderCurrent(), 140)
  })
  back.addEventListener('click', () => {
    const parent = currentFolderId ? parentById.get(currentFolderId) ?? null : null
    currentFolderId = parent
    currentFolderTitle = parent ? findFolder(rootNodes, parent)?.title ?? '书签栏' : '书签栏'
    void renderCurrent()
  })
  document.querySelector<HTMLButtonElement>('#open-bookmark-manager')?.addEventListener('click', async () => {
    try {
      await chrome.tabs.create({ url: 'chrome://bookmarks/' })
      popover.hidePopover()
    } catch (error) {
      console.error('书签管理器打开失败', error)
      showStatus('无法打开书签管理器，请重试。')
    }
  })
  const refreshIfOpen = (): void => {
    if (popover.matches(':popover-open')) void refreshBookmarks()
  }
  try {
    chrome.bookmarks.onCreated.addListener(refreshIfOpen)
    chrome.bookmarks.onChanged.addListener(refreshIfOpen)
    chrome.bookmarks.onRemoved.addListener(refreshIfOpen)
    chrome.bookmarks.onMoved.addListener(refreshIfOpen)
  } catch (error) {
    console.error('书签实时更新不可用', error)
    showStatus('书签实时更新不可用，重新打开面板可刷新。')
  }
}
