import type { AssetMime, AssetRecord } from '../types'

const USER_IMAGE_TYPES = new Set<AssetMime>(['image/png', 'image/jpeg', 'image/webp'])
const ICON_MAX_BYTES = 2 * 1024 * 1024
const BACKGROUND_MAX_BYTES = 10 * 1024 * 1024
const ICON_MAX_OUTPUT_BYTES = 256 * 1024

function validateUserImage(file: File, maxBytes: number): void {
  if (!USER_IMAGE_TYPES.has(file.type as AssetMime)) throw new Error('仅支持 PNG、JPEG 或 WebP 图片')
  if (file.size === 0) throw new Error('图片文件为空')
  if (file.size > maxBytes) throw new Error(`图片不能超过 ${Math.round(maxBytes / 1024 / 1024)} MB`)
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob)
  } catch {
    throw new Error('无法解码这张图片，请选择有效的图片文件')
  }
}

function dimensions(bitmap: ImageBitmap, maxDimension: number): { width: number; height: number } {
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
  return {
    width: Math.max(1, Math.round(bitmap.width * scale)),
    height: Math.max(1, Math.round(bitmap.height * scale))
  }
}

async function encode(bitmap: ImageBitmap, maxDimension: number, quality: number): Promise<Blob> {
  const { width, height } = dimensions(bitmap, maxDimension)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器无法处理图片')
  context.drawImage(bitmap, 0, 0, width, height)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('图片编码失败')), 'image/webp', quality)
  })
  canvas.width = 1
  canvas.height = 1
  return blob
}

function mimeOf(blob: Blob): AssetMime {
  if (USER_IMAGE_TYPES.has(blob.type as AssetMime)) return blob.type as AssetMime
  return 'image/png'
}

export async function processIconBlob(source: Blob, shortcutId: string): Promise<AssetRecord> {
  const bitmap = await decode(source)
  try {
    let best: Blob | null = null
    let bestDimensions = dimensions(bitmap, 128)
    for (const size of [128, 96, 64]) {
      for (const quality of [.86, .72, .55]) {
        const candidate = await encode(bitmap, size, quality)
        if (!best || candidate.size < best.size) {
          best = candidate
          bestDimensions = dimensions(bitmap, size)
        }
        if (candidate.size <= ICON_MAX_OUTPUT_BYTES) {
          return { key: `icon:${shortcutId}`, blob: candidate, mime: mimeOf(candidate), ...dimensions(bitmap, size), createdAt: Date.now() }
        }
      }
    }
    if (!best) throw new Error('图片编码失败')
    return { key: `icon:${shortcutId}`, blob: best, mime: mimeOf(best), ...bestDimensions, createdAt: Date.now() }
  } finally {
    bitmap.close()
  }
}

export async function processIconFile(file: File, shortcutId: string): Promise<AssetRecord> {
  validateUserImage(file, ICON_MAX_BYTES)
  return processIconBlob(file, shortcutId)
}

export async function processBackgroundFile(file: File, key: string): Promise<AssetRecord> {
  validateUserImage(file, BACKGROUND_MAX_BYTES)
  const bitmap = await decode(file)
  try {
    const outputDimensions = dimensions(bitmap, 2560)
    const encoded = await encode(bitmap, 2560, .86)
    const useOriginal = Math.max(bitmap.width, bitmap.height) <= 2560 && encoded.size > file.size
    return {
      key,
      blob: useOriginal ? file : encoded,
      mime: useOriginal ? file.type as AssetMime : mimeOf(encoded),
      width: useOriginal ? bitmap.width : outputDimensions.width,
      height: useOriginal ? bitmap.height : outputDimensions.height,
      createdAt: Date.now()
    }
  } finally {
    bitmap.close()
  }
}
